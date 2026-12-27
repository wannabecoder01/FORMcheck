import { NextResponse } from "next/server";
import crypto from "node:crypto";
import path from "node:path";
import { getSupabaseAdmin, logErrorEvent } from "@/lib/supabase";

export const runtime = "nodejs";

const TEMP_BUCKET = "temp-videos";
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB matches Supabase free tier bucket limit

// Maps incoming browser MIME types -> { storageMime (for Supabase), geminiMime (for Gemini) }
const MIME_MAP: Record<string, { storageMime: string; geminiMime: string }> = {
  "video/mp4": { storageMime: "video/mp4", geminiMime: "video/mp4" },
  "video/quicktime": { storageMime: "video/quicktime", geminiMime: "video/mov" },
  "video/mov": { storageMime: "video/quicktime", geminiMime: "video/mov" },
  "video/webm": { storageMime: "video/webm", geminiMime: "video/webm" },
  "video/mpeg": { storageMime: "video/mpeg", geminiMime: "video/mpeg" },
  "video/mpg": { storageMime: "video/mpeg", geminiMime: "video/mpg" },
  "video/avi": { storageMime: "video/avi", geminiMime: "video/avi" },
  "video/3gpp": { storageMime: "video/3gpp", geminiMime: "video/3gpp" },
};

const EXT_MAP: Record<string, { ext: string; storageMime: string; geminiMime: string }> = {
  ".mp4": { ext: ".mp4", storageMime: "video/mp4", geminiMime: "video/mp4" },
  ".mov": { ext: ".mov", storageMime: "video/quicktime", geminiMime: "video/mov" },
  ".webm": { ext: ".webm", storageMime: "video/webm", geminiMime: "video/webm" },
  ".mpeg": { ext: ".mpeg", storageMime: "video/mpeg", geminiMime: "video/mpeg" },
  ".mpg": { ext: ".mpg", storageMime: "video/mpeg", geminiMime: "video/mpg" },
  ".avi": { ext: ".avi", storageMime: "video/avi", geminiMime: "video/avi" },
  ".3gp": { ext: ".3gp", storageMime: "video/3gpp", geminiMime: "video/3gpp" },
};

function resolveMimeInfo(fileName: string, rawMime: string) {
  const ext = path.extname(fileName || "").toLowerCase();
  const normalized = rawMime?.toLowerCase().trim();
  if (normalized && MIME_MAP[normalized]) {
    return {
      ext: EXT_MAP[ext]?.ext || (normalized === "video/quicktime" ? ".mov" : ".mp4"),
      ...MIME_MAP[normalized],
    };
  }
  if (ext && EXT_MAP[ext]) {
    return EXT_MAP[ext];
  }
  return null;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      { code: "API_KEY_MISSING", error: "GEMINI_API_KEY is not configured yet." },
      { status: 503 },
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      {
        code: "SUPABASE_MISSING",
        error: "Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable large phone video uploads.",
      },
      { status: 503 },
    );
  }

  try {
    const body = (await request.json()) as {
      fileName?: string;
      mimeType?: string;
      fileSizeBytes?: number;
    };

    const fileName = String(body.fileName || "workout-video.mp4").slice(0, 120);
    const fileSizeBytes = Number(body.fileSizeBytes ?? 0);

    if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
      return NextResponse.json({ error: "Invalid video file size." }, { status: 400 });
    }

    if (fileSizeBytes > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        {
          error: `Video is larger than 50 MB (${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB). Trim it to 5–20 seconds.`,
        },
        { status: 400 },
      );
    }

    const mimeInfo = resolveMimeInfo(fileName, String(body.mimeType || ""));
    if (!mimeInfo) {
      return NextResponse.json(
        { error: "Unsupported video format. Please upload an MP4, MOV, or WebM clip." },
        { status: 400 },
      );
    }

    // Ensure private temp-videos bucket exists (auto-create safely if missing)
    const { data: buckets } = await supabase.storage.listBuckets();
    if (!buckets?.some((b) => b.name === TEMP_BUCKET)) {
      await supabase.storage.createBucket(TEMP_BUCKET, {
        public: false,
        fileSizeLimit: MAX_VIDEO_BYTES,
        allowedMimeTypes: [
          "video/mp4",
          "video/quicktime",
          "video/webm",
          "video/mpeg",
          "video/avi",
          "video/3gpp",
        ],
      });
    }

    const storagePath = `uploads/${Date.now()}-${crypto.randomUUID()}${mimeInfo.ext}`;
    const { data: signed, error: signedErr } = await supabase.storage
      .from(TEMP_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (signedErr || !signed?.signedUrl) {
      await logErrorEvent({
        source: "api_analyze",
        errorCode: "SUPABASE_SIGNED_URL_ERROR",
        message: signedErr?.message || "Failed to create Supabase signed upload URL.",
        context: { fileName, fileSizeBytes, storageMime: mimeInfo.storageMime },
      });
      return NextResponse.json(
        { error: "Could not prepare secure video upload. Please try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      signedUrl: signed.signedUrl,
      storagePath: signed.path,
      storageMime: mimeInfo.storageMime,
      geminiMime: mimeInfo.geminiMime,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload setup failed.";
    await logErrorEvent({
      source: "api_analyze",
      errorCode: "UPLOAD_URL_EXCEPTION",
      message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
