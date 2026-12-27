import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { EXERCISES, EXERCISE_MAP, isValidExerciseId } from "@/lib/exercises";
import {
  fetchRecentTuningNotes,
  getSupabaseAdmin,
  logErrorEvent,
  saveFormAnalysis,
  type FeedbackEntry,
} from "@/lib/supabase";
import type { ExerciseId, FormAnalysisResult } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const TEMP_BUCKET = "temp-videos";
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB cap

// In-memory cache keyed by SHA-256 of video bytes + exerciseOverride + userNote
// Ensures re-analyzing the exact same video produces the exact same consistent score (fixes Video 11).
const globalCache = globalThis as typeof globalThis & {
  __formcheckAnalysisCache?: Map<string, FormAnalysisResult>;
};
const analysisCache = (globalCache.__formcheckAnalysisCache ??= new Map<
  string,
  FormAnalysisResult
>());

const ALLOWED_MIME_MAP: Record<string, string> = {
  "video/mp4": "video/mp4",
  "video/quicktime": "video/mov",
  "video/mov": "video/mov",
  "video/webm": "video/webm",
  "video/mpeg": "video/mpeg",
  "video/mpg": "video/mpg",
  "video/avi": "video/avi",
  "video/3gpp": "video/3gpp",
};

const EXT_MIME_MAP: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/mov",
  ".webm": "video/webm",
  ".mpeg": "video/mpeg",
  ".mpg": "video/mpg",
  ".avi": "video/avi",
  ".3gp": "video/3gpp",
};

const JointItemSchema = z.object({
  status: z.enum(["good", "watch", "not_visible"]),
  note: z.string(),
});

const GeminiResponseSchema = z.object({
  detectedExerciseId: z.string(),
  detectedExerciseName: z.string(),
  detectionConfidence: z.enum(["high", "medium", "low"]),
  needsExerciseConfirmation: z.boolean(),
  overallScore: z.number().min(0).max(100),
  verdict: z.enum([
    "Strong Form",
    "Solid Foundation",
    "Needs Adjustment",
    "Reset & Rebuild",
  ]),
  summary: z.string(),
  cameraQualityNote: z.string(),
  estimatedReps: z.number().nullable(),
  jointCheck: z.object({
    elbows: JointItemSchema,
    knees: JointItemSchema,
    back: JointItemSchema,
  }),
  strengths: z.array(z.string()),
  corrections: z.array(
    z.object({
      title: z.string(),
      bodyArea: z.string(),
      severity: z.enum(["high", "medium", "low"]),
      timestampSeconds: z.number().nullable(),
      observation: z.string(),
      howToFix: z.string(),
      drill: z.string(),
      matchedVideoId: z.string().nullable().optional(),
    }),
  ),
  nextSessionFocus: z.string(),
});

const JOINT_ITEM_JSON_SCHEMA = {
  type: "object",
  properties: {
    status: {
      type: "string",
      enum: ["good", "watch", "not_visible"],
      description:
        "good = clean form, watch = correction needed, not_visible = cropped/obscured.",
    },
    note: {
      type: "string",
      description: "Concise 1-sentence observation about this joint/region.",
    },
  },
  required: ["status", "note"],
};

const RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    detectedExerciseId: {
      type: "string",
      description:
        "Exact matching ID from the supported catalog (bicep-curl, hammer-curl, bench-press, incline-bench-press, chest-fly, push-up, dips, tricep-pushdown, pull-up, lat-pulldown, barbell-row, seated-cable-row, face-pull, shoulder-press, lateral-raise [also known as shoulder fly / side raise], squat, deadlift, romanian-deadlift, lunge, bulgarian-split-squat, leg-press, hanging-leg-raise, plank), or closest match.",
    },
    detectedExerciseName: {
      type: "string",
      description: "Exact human-readable name of the exercise observed in the video.",
    },
    detectionConfidence: {
      type: "string",
      enum: ["high", "medium", "low"],
      description: "How confident you are in identifying the exact exercise.",
    },
    needsExerciseConfirmation: {
      type: "boolean",
      description:
        "Set true if the clip is unclear, cropped, or unusual so we can ask the user to confirm the exercise.",
    },
    overallScore: {
      type: "number",
      description:
        "Strict, calibrated score 0-100 judged against an experienced lifter (~2+ years training). Do NOT inflate scores.",
    },
    verdict: {
      type: "string",
      enum: ["Strong Form", "Solid Foundation", "Needs Adjustment", "Reset & Rebuild"],
    },
    summary: {
      type: "string",
      description: "Concise 2-sentence honest coaching summary.",
    },
    cameraQualityNote: {
      type: "string",
      description: "Brief note on whether the camera angle clearly showed elbows, knees, back, and full ROM.",
    },
    estimatedReps: {
      type: ["number", "null"],
      description: "Number of visible repetitions completed, or null for isometric holds like Plank.",
    },
    jointCheck: {
      type: "object",
      properties: {
        elbows: JOINT_ITEM_JSON_SCHEMA,
        knees: JOINT_ITEM_JSON_SCHEMA,
        back: JOINT_ITEM_JSON_SCHEMA,
      },
      required: ["elbows", "knees", "back"],
    },
    strengths: {
      type: "array",
      items: { type: "string" },
      description: "1 to 3 specific things performed well (only cite genuinely solid execution).",
    },
    corrections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short actionable headline (max 8 words)." },
          bodyArea: {
            type: "string",
            description: "e.g. Elbows, Knees, Back & Spine, Tempo, Range of Motion, Setup / Leg Drive.",
          },
          severity: { type: "string", enum: ["high", "medium", "low"] },
          timestampSeconds: {
            type: ["number", "null"],
            description: "Approximate second in the video where the issue is easiest to spot.",
          },
          observation: {
            type: "string",
            description: "What was actually visible in the clip (be honest if partially obscured).",
          },
          howToFix: {
            type: "string",
            description: "Clear coaching cue the user can apply immediately. Recommend lowering weight when momentum/form breaks down.",
          },
          drill: {
            type: "string",
            description: "One simple corrective drill or warm-up to reinforce the fix.",
          },
          matchedVideoId: {
            type: ["string", "null"],
            description: "ID of the most relevant reference video from the provided list.",
          },
        },
        required: [
          "title",
          "bodyArea",
          "severity",
          "timestampSeconds",
          "observation",
          "howToFix",
          "drill",
        ],
      },
      description: "1 to 5 prioritized corrections sorted from highest to lowest impact.",
    },
    nextSessionFocus: {
      type: "string",
      description: "Single memorable cue to focus on next workout.",
    },
  },
  required: [
    "detectedExerciseId",
    "detectedExerciseName",
    "detectionConfidence",
    "needsExerciseConfirmation",
    "overallScore",
    "verdict",
    "summary",
    "cameraQualityNote",
    "estimatedReps",
    "jointCheck",
    "strengths",
    "corrections",
    "nextSessionFocus",
  ],
};

function resolveMimeType(file: File): string | null {
  const fromHeader = file.type?.toLowerCase().trim();
  if (fromHeader && ALLOWED_MIME_MAP[fromHeader]) {
    return ALLOWED_MIME_MAP[fromHeader];
  }
  const ext = path.extname(file.name || "").toLowerCase();
  return EXT_MIME_MAP[ext] ?? null;
}

function buildCalibratedPrompt(
  exerciseOverride: string,
  userNote: string,
  tuningNotes: FeedbackEntry[],
): string {
  const isCustomOverride =
    exerciseOverride !== "" && exerciseOverride !== "auto";
  const matchedCatalogExercise =
    isCustomOverride && isValidExerciseId(exerciseOverride)
      ? EXERCISE_MAP[exerciseOverride]
      : null;

  const tuningBlock =
    tuningNotes.length > 0
      ? [
          ``,
          `RECENT COACH CALIBRATION NOTES (Learn from past flagged analyses — do NOT repeat these mistakes):`,
          ...tuningNotes.map((f) => {
            const tags = f.reason_tags?.length ? `[${f.reason_tags.join(", ")}] ` : "";
            const note = f.note?.trim() ? f.note.trim() : "Flagged as inaccurate.";
            return `- ${f.exercise_name} (previously scored ${f.overall_score}/100): ${tags}${note}`;
          }),
        ].join("\n")
      : "";

  const coreRubric = [
    `STRICT, NON-LENIENT GRADING RUBRIC (Experienced Lifter Standard — ~2+ years in the gym):`,
    `Do NOT inflate scores out of politeness. Most decent gym sets have real imperfections and belong in the 60–74 range.`,
    `- 90–100 (Rare): Textbook coach-level form, zero meaningful flaws.`,
    `- 75–89: Strong experienced execution with only 1–2 minor polish cues (no high-severity flaws).`,
    `- 60–74: Moderate working form — solid effort, but noticeable imperfections (rushed tempo, slight momentum, missing arch/leg drive, short ROM, minor joint drift).`,
    `- 40–59: Clear form breakdowns (flared elbows, hunched/rounded back, excessive momentum, incomplete reps, chin missing bar, poor leg placement). Recommend reducing weight where appropriate.`,
    `- 0–39: Heavily compromised or unsafe form — reset lighter and rebuild.`,
    `Do NOT lower the form score merely because you are unsure which exercise is being performed.`,
    ``,
    `CRITICAL COACHING RULES (Apply to every clip):`,
    `1. PRIMARY JOINTS & POSTURE: Always inspect ELBOWS (angle/flare/drift/stacking), KNEES (tracking/valgus/bouncing/leg drive/foot position), BACK/SPINE (straight/neutral vs hunched/rounded vs arched, scapular retraction/back activation, torso swing), and HEAD/CHIN (chin up & neutral eyes-forward vs head dropped/chin tucked/craning forward).`,
    `   - Note on distinguishing Flys: Standing/seated dumbbells raised out to the SIDES = "lateral-raise" (Shoulder Fly / Side Raise). Lying on a bench or pec-deck machine squeezing arms across the CHEST = "chest-fly".`,
    `2. REP 1 VS LATER REPS: Do NOT heavily penalize minor initiation momentum or slight body swing on Rep 1 (getting into position or starting from dead hang is normal). Judge swinging and strictness primarily across REPS 2+.`,
    `3. NO SHORTCUT ASSUMPTIONS: Never assume a set is "good form" just because the legs aren't swinging! Always check back posture (hunched/rounded upper back vs engaged/braced spine) and full range of motion independently.`,
    `4. TEMPO & REP SPEED: Explicitly check whether reps are performed too fast / rushed / bounced without a controlled lowering phase. Fast, uncontrolled reps MUST be flagged and deducted.`,
    `5. MOMENTUM & WEIGHT: Distinguish slight late-set momentum from excessive momentum + incomplete reps. Whenever excessive momentum or breakdown appears, explicitly recommend lowering the weight.`,
    `6. HONESTY: Analyze ONLY what is genuinely visible. If a body part or landmark (e.g., feet/bar setup/chin height) is out of frame, mark not_visible and note it in cameraQualityNote.`,
  ].join("\n");

  const catalogOverview = EXERCISES.map(
    (ex) =>
      `• ID "${ex.id}" (${ex.name}):\n  Guidelines: ${ex.guidelines.join(" | ")}\n  Videos: ${ex.referenceVideos
        .map((v) => `${v.id} (${v.focusTag})`)
        .join(", ")}`,
  ).join("\n");

  if (matchedCatalogExercise) {
    return [
      `You are a strict, honest strength & biomechanics coach evaluating a user-confirmed "${matchedCatalogExercise.name}" video.`,
      `Set detectedExerciseId to "${matchedCatalogExercise.id}", detectedExerciseName to "${matchedCatalogExercise.name}", detectionConfidence to "high", and needsExerciseConfirmation to false.`,
      ``,
      coreRubric,
      ``,
      `Exercise-Specific Guidelines:`,
      ...matchedCatalogExercise.guidelines.map((g, i) => `${i + 1}. ${g}`),
      ``,
      `Common Mistakes to catch:`,
      ...matchedCatalogExercise.commonMistakes.map((m) => `- ${m}`),
      ``,
      `Available reference videos (pick closest matchedVideoId for each correction):`,
      ...matchedCatalogExercise.referenceVideos.map(
        (v) => `- id: "${v.id}" | "${v.title}" (${v.focusTag})`,
      ),
      tuningBlock,
      userNote ? `\nAthlete note: "${userNote}"` : "",
      ``,
      `Return practical, plain-English feedback following the exact JSON schema. Avoid medical diagnoses.`,
    ].join("\n");
  }

  if (isCustomOverride) {
    // User typed a free-text exercise name via the "Wrong exercise?" workaround
    return [
      `You are a strict, honest strength & biomechanics coach.`,
      `The user explicitly told us the exercise in this video is: "${exerciseOverride}".`,
      `Trust the user's exercise name! Set detectedExerciseName to "${exerciseOverride}", pick the closest catalog ID for detectedExerciseId (or "bicep-curl" only if nothing matches), set detectionConfidence to "high", and needsExerciseConfirmation to false.`,
      ``,
      coreRubric,
      tuningBlock,
      userNote ? `\nAthlete note: "${userNote}"` : "",
      ``,
      `Return practical, plain-English feedback following the exact JSON schema. Avoid medical diagnoses.`,
    ].join("\n");
  }

  // Default: automatic detection (no exercise selector in UI)
  return [
    `You are a strict, honest strength & biomechanics coach.`,
    `STEP 1: Watch the video and automatically identify which exercise is being performed.`,
    `Match it to the closest ID from the catalog below. If you are uncertain or the angle hides key cues, set detectionConfidence to "low" and needsExerciseConfirmation to true (still give honest feedback without penalizing the score for uncertainty).`,
    ``,
    coreRubric,
    ``,
    `SUPPORTED EXERCISE CATALOG & GUIDELINES:`,
    catalogOverview,
    tuningBlock,
    userNote ? `\nAthlete note: "${userNote}"` : "",
    ``,
    `STEP 2: Grade form strictly against the detected exercise's rules and the rubric above. Return plain-English JSON matching the exact schema.`,
  ].join("\n");
}

function enforceScoreCaps(
  rawScore: number,
  corrections: Array<{ severity: "high" | "medium" | "low" }>,
): {
  score: number;
  verdict: FormAnalysisResult["verdict"];
} {
  const highCount = corrections.filter((c) => c.severity === "high").length;
  const mediumCount = corrections.filter((c) => c.severity === "medium").length;

  let score = Math.round(rawScore);

  // Prevent overly lenient scores when real flaws are present
  if (highCount >= 2) {
    score = Math.min(score, 58);
  } else if (highCount === 1) {
    score = Math.min(score, 72);
  } else if (mediumCount >= 2) {
    score = Math.min(score, 78);
  } else if (mediumCount === 1) {
    score = Math.min(score, 84);
  }

  score = Math.max(0, Math.min(100, score));

  const verdict: FormAnalysisResult["verdict"] =
    score >= 82
      ? "Strong Form"
      : score >= 66
        ? "Solid Foundation"
        : score >= 46
          ? "Needs Adjustment"
          : "Reset & Rebuild";

  return { score, verdict };
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        code: "API_KEY_MISSING",
        error:
          "GEMINI_API_KEY is not configured yet. Add it to .env.local and restart the dev server.",
      },
      { status: 503 },
    );
  }

  let tempFilePath: string | null = null;
  let uploadedFileName: string | null = null;
  let storagePathToDelete: string | null = null;
  const supabase = getSupabaseAdmin();
  const client = new GoogleGenAI({ apiKey });

  try {
    const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
    let exerciseOverride = "auto";
    let userNote = "";
    let originalFileName = "uploaded-video.mp4";
    let mimeType: string | null = null;
    let videoHash: string | null = null;
    let directFileUri: string | null = null;
    let buffer: Buffer | null = null;

    if (contentType.includes("application/json")) {
      const json = (await request.json()) as {
        storagePath?: string;
        fileName?: string;
        fileUri?: string;
        mimeType?: string;
        videoHash?: string;
        originalFileName?: string;
        exerciseOverride?: string;
        note?: string;
      };

      const storagePath = String(json.storagePath ?? "").trim();
      mimeType = String(json.mimeType ?? "video/mp4").trim();
      videoHash = json.videoHash ? String(json.videoHash).trim() : null;
      originalFileName = String(json.originalFileName ?? "uploaded-video.mp4").slice(0, 120);
      exerciseOverride = String(json.exerciseOverride ?? "auto").trim().slice(0, 80);
      userNote = String(json.note ?? "").trim().slice(0, 300);

      if (storagePath) {
        if (!supabase) {
          return NextResponse.json(
            { error: "Supabase is not configured on the server." },
            { status: 503 },
          );
        }
        storagePathToDelete = storagePath;

        // Download temporary clip server-to-server (zero CORS, zero Vercel 4.5 MB limit)
        const { data: blob, error: dlErr } = await supabase.storage
          .from(TEMP_BUCKET)
          .download(storagePath);

        if (dlErr || !blob) {
          throw new Error(
            `Could not retrieve uploaded video from storage: ${dlErr?.message || "File not found."}`,
          );
        }
        buffer = Buffer.from(await blob.arrayBuffer());
        if (!videoHash) {
          videoHash = crypto.createHash("sha256").update(buffer).digest("hex");
        }
      } else {
        // Legacy direct Gemini file reference support
        uploadedFileName = String(json.fileName ?? "").trim() || null;
        directFileUri = String(json.fileUri ?? "").trim() || null;
        if (!uploadedFileName || !directFileUri) {
          return NextResponse.json(
            { error: "Missing uploaded video reference." },
            { status: 400 },
          );
        }
      }
    } else {
      const formData = await request.formData();
      const fileEntry = formData.get("video");
      exerciseOverride = String(
        formData.get("exerciseOverride") ?? formData.get("exerciseId") ?? "auto",
      )
        .trim()
        .slice(0, 80);
      userNote = String(formData.get("note") ?? "").trim().slice(0, 300);

      if (!(fileEntry instanceof File)) {
        return NextResponse.json(
          { error: "Please attach a video file to analyze." },
          { status: 400 },
        );
      }

      if (fileEntry.size === 0) {
        return NextResponse.json(
          { error: "The uploaded video file appears to be empty." },
          { status: 400 },
        );
      }

      if (fileEntry.size > MAX_VIDEO_BYTES) {
        return NextResponse.json(
          {
            error:
              "Video is larger than 55 MB. Trim it to 5–20 seconds for faster analysis.",
          },
          { status: 400 },
        );
      }

      mimeType = resolveMimeType(fileEntry);
      if (!mimeType) {
        return NextResponse.json(
          {
            error:
              "Unsupported video format. Please upload an MP4, MOV, or WebM clip.",
          },
          { status: 400 },
        );
      }

      originalFileName = fileEntry.name || "uploaded-video.mp4";
      buffer = Buffer.from(await fileEntry.arrayBuffer());
      videoHash = crypto.createHash("sha256").update(buffer).digest("hex");
    }

    const cacheKey = videoHash
      ? `v4::${videoHash}::${exerciseOverride.toLowerCase()}::${userNote.toLowerCase()}`
      : null;

    if (cacheKey) {
      const cached = analysisCache.get(cacheKey);
      if (cached) {
        return NextResponse.json({
          ...cached,
          id: `cached-${crypto.randomUUID()}`,
          analyzedAt: new Date().toISOString(),
          videoFileName: originalFileName || cached.videoFileName,
          reusedCachedResult: true,
        } satisfies FormAnalysisResult);
      }
    }

    const preferredModel =
      process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const candidateModels = Array.from(
      new Set([
        preferredModel,
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-3.8-flash",
      ]),
    );

    let uploadedUri = directFileUri;

    if (!uploadedFileName || !uploadedUri) {
      const ext = path.extname(originalFileName) || ".mp4";
      tempFilePath = path.join(os.tmpdir(), `formcheck-${crypto.randomUUID()}${ext}`);
      await fs.writeFile(tempFilePath, buffer!);

      const uploaded = await client.files.upload({
        file: tempFilePath,
        config: { mimeType },
      });

      uploadedFileName = uploaded.name ?? null;
      uploadedUri = uploaded.uri ?? null;
      if (!uploadedFileName || !uploadedUri) {
        throw new Error("Gemini Files API did not return a valid file URI.");
      }
    }

    let currentFile = await client.files.get({ name: uploadedFileName });
    const maxAttempts = 30;
    let attempts = 0;

    while (currentFile.state === "PROCESSING" && attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      currentFile = await client.files.get({ name: uploadedFileName });
      attempts += 1;
    }

    if (currentFile.state === "FAILED") {
      throw new Error(
        "Gemini could not process this video. Try re-exporting as MP4 (H.264).",
      );
    }
    if (currentFile.state !== "ACTIVE") {
      throw new Error(
        "Video processing timed out. Try uploading a shorter 5–15 second clip.",
      );
    }

    const tuningNotes = await fetchRecentTuningNotes();
    const prompt = buildCalibratedPrompt(exerciseOverride, userNote, tuningNotes);

    let rawText = "";
    let modelUsed = preferredModel;
    let lastError =
      "All Gemini models are temporarily unavailable. Please try again shortly.";

    for (const candidateModel of candidateModels) {
      const apiResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            model: candidateModel,
            input: [
              {
                type: "video",
                uri: currentFile.uri ?? uploadedUri,
                mime_type: currentFile.mimeType ?? mimeType,
              },
              {
                type: "text",
                text: prompt,
              },
            ],
            generation_config: {
              temperature: 0,
              seed: 42,
            },
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: RESPONSE_JSON_SCHEMA,
            },
          }),
        },
      );

      if (apiResponse.status === 503 || apiResponse.status === 429) {
        const body = await apiResponse.text();
        lastError = `${candidateModel} returned HTTP ${apiResponse.status}: ${body.slice(0, 180)}`;
        continue;
      }

      if (!apiResponse.ok) {
        const body = await apiResponse.text();
        throw new Error(`Gemini error (${apiResponse.status}): ${body.slice(0, 260)}`);
      }

      const data = (await apiResponse.json()) as {
        steps?: Array<{
          type?: string;
          content?: Array<{ type?: string; text?: string }>;
        }>;
      };

      const textParts: string[] = [];
      for (const step of data.steps ?? []) {
        if (step.type === "model_output") {
          for (const part of step.content ?? []) {
            if (part.type === "text" && typeof part.text === "string") {
              textParts.push(part.text);
            }
          }
        }
      }

      rawText = textParts.join("").trim();
      modelUsed = candidateModel;
      break;
    }

    if (!rawText) {
      throw new Error(lastError);
    }

    const parsedJson = JSON.parse(rawText);
    const validated = GeminiResponseSchema.parse(parsedJson);

    const isAuto = exerciseOverride === "" || exerciseOverride === "auto";
    const resolvedExerciseId: ExerciseId = isValidExerciseId(exerciseOverride)
      ? exerciseOverride
      : isValidExerciseId(validated.detectedExerciseId)
        ? validated.detectedExerciseId
        : "bicep-curl";

    const resolvedName =
      !isAuto && !isValidExerciseId(exerciseOverride)
        ? exerciseOverride
        : validated.detectedExerciseName || EXERCISE_MAP[resolvedExerciseId].name;

    const { score, verdict } = enforceScoreCaps(
      validated.overallScore,
      validated.corrections,
    );

    const result: FormAnalysisResult = {
      id: `live-${crypto.randomUUID()}`,
      exerciseId: resolvedExerciseId,
      exerciseName: resolvedName,
      autoDetected: isAuto,
      detectionConfidence: validated.detectionConfidence,
      needsExerciseConfirmation: validated.needsExerciseConfirmation,
      reusedCachedResult: false,
      overallScore: score,
      verdict,
      summary: validated.summary,
      cameraQualityNote: validated.cameraQualityNote,
      estimatedReps: validated.estimatedReps,
      jointCheck: validated.jointCheck,
      strengths: validated.strengths,
      corrections: validated.corrections.map((c, idx) => ({
        id: `corr-${idx + 1}`,
        title: c.title,
        bodyArea: c.bodyArea,
        severity: c.severity,
        timestampSeconds:
          typeof c.timestampSeconds === "number" && c.timestampSeconds >= 0
            ? Math.round(c.timestampSeconds)
            : null,
        observation: c.observation,
        howToFix: c.howToFix,
        drill: c.drill,
        matchedVideoId: c.matchedVideoId ?? undefined,
      })),
      nextSessionFocus: validated.nextSessionFocus,
      analyzedAt: new Date().toISOString(),
      mode: "live",
      modelUsed,
      videoFileName: originalFileName,
    };

    if (cacheKey) {
      if (analysisCache.size >= 100) {
        const oldestKey = analysisCache.keys().next().value;
        if (oldestKey) analysisCache.delete(oldestKey);
      }
      analysisCache.set(cacheKey, result);
    }
    await saveFormAnalysis(result);

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Something went wrong while analyzing your video.";
    await logErrorEvent({
      source: "api_analyze",
      severity: "error",
      errorCode: "ANALYZE_EXCEPTION",
      message,
      context: {
        userAgent: request.headers.get("user-agent") ?? "unknown",
      },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (storagePathToDelete && supabase) {
      try {
        await supabase.storage.from(TEMP_BUCKET).remove([storagePathToDelete]);
      } catch {
        // Non-fatal: temporary upload cleanup
      }
    }
    if (uploadedFileName) {
      try {
        await client.files.delete({ name: uploadedFileName });
      } catch {
        // Non-fatal: Gemini auto-deletes uploaded files after 48 hours
      }
    }
    if (tempFilePath) {
      try {
        await fs.unlink(tempFilePath);
      } catch {
        // Non-fatal cleanup error
      }
    }
  }
}
