"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  History,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { EXERCISE_MAP } from "@/lib/exercises";
import { buildDemoAnalysis } from "@/lib/sample-analysis";
import type {
  AppStatusResponse,
  FormAnalysisResult,
} from "@/lib/types";
import { ProcessingScreen } from "./ProcessingScreen";
import { ResultsView } from "./ResultsView";
import { SetupModal } from "./SetupModal";

type AppStage = "idle" | "processing" | "results";

const STORAGE_HISTORY_KEY = "formcheck_history_v1";

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FormCheckApp() {
  const [stage, setStage] = useState<AppStage>("idle");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [athleteNote, setAthleteNote] = useState("");
  const [dragging, setDragging] = useState(false);
  const [showRubric, setShowRubric] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDemoRun, setIsDemoRun] = useState(false);
  const [processingLabel, setProcessingLabel] = useState("your clip");
  const [result, setResult] = useState<FormAnalysisResult | null>(null);
  const [history, setHistory] = useState<FormAnalysisResult[]>([]);
  const [showSetup, setShowSetup] = useState(false);
  const [status, setStatus] = useState<AppStatusResponse>({
    aiConfigured: false,
    model: "gemini-3.5-flash-lite",
    privateVideos: {
      "bicep-curl": null,
      "bench-press": null,
      "pull-up": null,
      "lat-pulldown": null,
      squat: null,
      "hanging-leg-raise": null,
      "shoulder-press": null,
      "lateral-raise": null,
      "chest-fly": null,
      "push-up": null,
      plank: null,
    },
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (savedHistory) setHistory(JSON.parse(savedHistory));
    } catch {}
  }, []);

  useEffect(() => {
    fetch("/api/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AppStatusResponse | null) => {
        if (data) setStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const pushHistory = (entry: FormAnalysisResult) => {
    setHistory((prev) => {
      const updated = [entry, ...prev].slice(0, 12);
      try {
        localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_HISTORY_KEY);
    } catch {}
  };

  const acceptFile = (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);

    if (
      !file.type.startsWith("video/") &&
      !/\.(mp4|mov|webm|avi|mpg|mpeg|3gp)$/i.test(file.name)
    ) {
      setErrorMessage("Please choose a video file (MP4, MOV, or WebM).");
      return;
    }

    if (file.size > 55 * 1024 * 1024) {
      setErrorMessage(
        "This clip is over 55 MB. Trim it to 5–20 seconds for quick analysis.",
      );
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setVideoDuration(null);
  };

  const removeVideo = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(null);
    setVideoUrl(null);
    setVideoDuration(null);
    setErrorMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const runDemoWalkthrough = async (fileName?: string) => {
    setErrorMessage(null);
    setIsDemoRun(true);
    setProcessingLabel("your clip");
    setStage("processing");

    await new Promise((resolve) => setTimeout(resolve, 2400));

    const demo = buildDemoAnalysis(
      "bicep-curl",
      fileName ?? videoFile?.name ?? "sample-clip.mp4",
      true,
    );
    setResult(demo);
    pushHistory(demo);
    setStage("results");
  };

  const runAnalysis = async (exerciseOverride?: string) => {
    if (!videoFile) {
      fileInputRef.current?.click();
      return;
    }

    if (!status.aiConfigured) {
      setShowSetup(true);
      return;
    }

    setErrorMessage(null);
    setIsDemoRun(false);
    setProcessingLabel(exerciseOverride ? exerciseOverride : "your clip");
    setStage("processing");

    try {
      // 1. Compute SHA-256 fingerprint locally so re-uploading the same clip keeps a consistent score
      let videoHash: string | null = null;
      try {
        if (typeof crypto !== "undefined" && crypto.subtle) {
          const buf = await videoFile.arrayBuffer();
          const digest = await crypto.subtle.digest("SHA-256", buf);
          videoHash = Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
        }
      } catch {
        videoHash = null;
      }

      // 2. Get a one-time resumable upload URL from our server (API key stays strictly server-side)
      const startUploadRes = await fetch("/api/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: videoFile.name,
          mimeType: videoFile.type || "video/mp4",
          fileSizeBytes: videoFile.size,
        }),
      });

      const startText = await startUploadRes.text();
      let startPayload: { uploadUrl?: string; mimeType?: string; error?: string; code?: string } | null = null;
      try {
        startPayload = startText ? JSON.parse(startText) : null;
      } catch {
        startPayload = null;
      }

      if (!startUploadRes.ok || !startPayload?.uploadUrl) {
        if (startPayload?.code === "API_KEY_MISSING") {
          setStage("idle");
          setShowSetup(true);
          return;
        }
        throw new Error(
          startPayload?.error ||
            `Could not start upload (HTTP ${startUploadRes.status}).`,
        );
      }

      // 3. Upload video bytes straight from phone/browser to Google Gemini (bypasses Vercel 4.5 MB cap!)
      const directMime = startPayload.mimeType || videoFile.type || "video/mp4";
      const directUploadRes = await fetch(startPayload.uploadUrl, {
        method: "POST",
        headers: {
          "X-Goog-Upload-Offset": "0",
          "X-Goog-Upload-Command": "upload, finalize",
          "Content-Type": directMime,
        },
        body: videoFile,
      });

      const directText = await directUploadRes.text();
      let directPayload: { file?: { name?: string; uri?: string; mimeType?: string } } | null = null;
      try {
        directPayload = directText ? JSON.parse(directText) : null;
      } catch {
        directPayload = null;
      }

      const uploadedFile = directPayload?.file;
      if (!directUploadRes.ok || !uploadedFile?.name || !uploadedFile?.uri) {
        throw new Error(
          `Direct video upload failed (HTTP ${directUploadRes.status}). Please retry on a stable connection.`,
        );
      }

      // 4. Send only the tiny JSON reference (< 1 KB) to /api/analyze
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: uploadedFile.name,
          fileUri: uploadedFile.uri,
          mimeType: uploadedFile.mimeType || directMime,
          videoHash,
          originalFileName: videoFile.name,
          exerciseOverride: exerciseOverride || "auto",
          note: athleteNote.trim(),
        }),
      });

      const rawBody = await response.text();
      let payload: (Partial<FormAnalysisResult> & { code?: string; error?: string }) | null = null;
      try {
        payload = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        if (payload?.code === "API_KEY_MISSING") {
          setStage("idle");
          setShowSetup(true);
          return;
        }

        const sizeMb = (videoFile.size / (1024 * 1024)).toFixed(1);
        const errorCode =
          response.status === 504 ? "HTTP_504_TIMEOUT" : `HTTP_${response.status}`;

        const friendlyMessage =
          response.status === 504
            ? "Analysis timed out on the server. Try a shorter 5–15 second clip."
            : payload?.error ||
              `Server returned HTTP ${response.status} (non-JSON response). Check /logs for details.`;

        fetch("/api/logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "client",
            errorCode,
            message: friendlyMessage,
            context: {
              httpStatus: response.status,
              contentType: response.headers.get("content-type"),
              fileName: videoFile.name,
              fileSizeMb: Number(sizeMb),
              mimeType: videoFile.type,
              rawSnippet: rawBody.slice(0, 300),
            },
          }),
        }).catch(() => {});

        throw new Error(friendlyMessage);
      }

      if (!payload) {
        throw new Error("Empty response received from server. Check /logs for details.");
      }

      const liveResult = payload as FormAnalysisResult;
      setResult(liveResult);
      pushHistory(liveResult);
      setStage("results");
    } catch (err) {
      setStage("idle");
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong analyzing your video.";
      setErrorMessage(message);

      if (err instanceof Error && !/^Analysis timed out|^Server returned HTTP/.test(message)) {
        fetch("/api/logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: "client",
            errorCode: err.name || "CLIENT_FETCH_ERROR",
            message,
            context: {
              fileName: videoFile.name,
              fileSizeMb: Number((videoFile.size / (1024 * 1024)).toFixed(1)),
              mimeType: videoFile.type,
              online: typeof navigator !== "undefined" ? navigator.onLine : null,
            },
          }),
        }).catch(() => {});
      }
    }
  };

  const openHistoryItem = (item: FormAnalysisResult) => {
    setResult(item);
    if (videoFile?.name !== item.videoFileName) {
      setVideoFile(null);
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
        setVideoUrl(null);
      }
    }
    setStage("results");
  };

  const resetToDashboard = () => {
    setStage("idle");
    setErrorMessage(null);
    setResult(null);
  };

  return (
    <div className="min-h-screen bg-[#f7f7f4]">
      {/* Minimal Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#e8e6e0] bg-[#f7f7f4]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={resetToDashboard}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141413] text-white">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12l5 5L20 7" />
              </svg>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold tracking-tight text-[#141413]">
                FormCheck
              </span>
              <span className="hidden rounded-full bg-[#e9e8e2] px-2 py-0.5 text-[10px] font-medium text-[#52514c] sm:inline">
                v1
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <Link
              href="/logs"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e4de] bg-white px-3 text-xs font-medium text-[#52514c] transition hover:border-[#cfccc4] hover:text-[#141413]"
              title="View error logs and saved analyses"
            >
              <Activity className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logs</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowSetup(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e4de] bg-white px-3 text-xs font-medium text-[#141413] transition hover:border-[#cfccc4]"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status.aiConfigured ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              <span>{status.aiConfigured ? "AI Ready" : "Preview Mode"}</span>
              <Settings2 className="ml-0.5 h-3.5 w-3.5 text-[#686762]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
        {stage === "idle" && (
          <div className="animate-slide-up pb-16">
            <div className="max-w-xl">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#686762]">
                AI Technique Coach · Calibrated Grading
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
                Upload a set. Fix your form.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#686762]">
                Just drop your clip—we automatically identify the exercise and grade your{" "}
                <strong className="font-medium text-[#141413]">
                  elbows, knees, back, tempo & range of motion
                </strong>{" "}
                honestly against experienced-lifter standards.
              </p>
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-12">
              {/* Minimal Upload Card (no exercise picker clutter!) */}
              <div className="space-y-5 lg:col-span-8">
                <section className="rounded-3xl border border-[#e6e4de] bg-white p-5 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#686762]">
                      Upload Workout Clip
                    </span>
                    <span className="font-mono text-[11px] text-[#8d8c86]">
                      MP4 / MOV / WebM · max 55 MB
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*,.mp4,.mov,.webm"
                    onChange={(e) => acceptFile(e.target.files?.[0])}
                    className="hidden"
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="video/*"
                    capture="environment"
                    onChange={(e) => acceptFile(e.target.files?.[0])}
                    className="hidden"
                  />

                  {!videoFile ? (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        acceptFile(e.dataTransfer.files?.[0]);
                      }}
                      onClick={() => fileInputRef.current?.click()}
                      className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center transition ${
                        dragging
                          ? "border-[#141413] bg-[#f2f1ec]"
                          : "border-[#d8d5cc] bg-[#fafaf8] hover:border-[#b5b2a8] hover:bg-[#f5f4f0]"
                      }`}
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e6e4de] bg-white shadow-xs">
                        <Upload className="h-5 w-5 text-[#141413]" />
                      </div>
                      <p className="mt-4 text-sm font-semibold text-[#141413]">
                        Drop any exercise video here
                      </p>
                      <p className="mt-1 text-xs text-[#7b7a74]">
                        Film from a 45° angle so elbows, knees, and back are clearly visible (5–20s works best)
                      </p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cameraInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-[#141413] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#2a2a28]"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Take a Video
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            fileInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-2 rounded-full border border-[#d8d5cc] bg-white px-5 py-2.5 text-xs font-medium text-[#141413] transition hover:border-[#141413]"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Upload Video
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 overflow-hidden rounded-2xl border border-[#e6e4de] bg-[#fafaf8]">
                      <div className="relative bg-[#141413]">
                        {videoUrl && (
                          <video
                            src={videoUrl}
                            controls
                            playsInline
                            onLoadedMetadata={(e) => {
                              const d = e.currentTarget.duration;
                              if (Number.isFinite(d)) setVideoDuration(d);
                            }}
                            className="aspect-video w-full object-contain"
                          />
                        )}
                        <button
                          type="button"
                          onClick={removeVideo}
                          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80"
                          aria-label="Remove selected video"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                        <span className="truncate font-medium text-[#141413]">
                          {videoFile.name}
                        </span>
                        <div className="flex items-center gap-3 font-mono text-[11px] text-[#686762]">
                          <span>{formatFileSize(videoFile.size)}</span>
                          {videoDuration !== null && (
                            <span>{Math.round(videoDuration)}s</span>
                          )}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="font-sans font-medium text-[#141413] underline underline-offset-2"
                          >
                            Change
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Collapsible Grading Rubric */}
                  <div className="mt-4 rounded-2xl border border-[#efeee9] bg-[#fafaf8]">
                    <button
                      type="button"
                      onClick={() => setShowRubric((v) => !v)}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs"
                    >
                      <span className="text-[#52514c]">
                        <strong className="font-medium text-[#141413]">
                          What we check:
                        </strong>{" "}
                        Elbows, knees, back posture, rep speed, ROM & reps 2+ stability
                      </span>
                      <span className="ml-3 inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#686762]">
                        Grading guide
                        {showRubric ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                    </button>
                    {showRubric && (
                      <ul className="space-y-1.5 border-t border-[#efeee9] px-4 py-3 text-xs text-[#52514c]">
                        {[
                          "90–100: Rare coach-level textbook execution.",
                          "75–89: Strong experienced lifter (~2+ yrs) with minor polish cues.",
                          "60–74: Moderate working form with real imperfections (most solid sets).",
                          "40–59: Clear breakdowns (flare, hunched back, excess momentum, short ROM).",
                          "Re-uploading the exact same clip returns a consistent score.",
                        ].map((line, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Optional Athlete Note */}
                  <div className="mt-4">
                    <input
                      type="text"
                      value={athleteNote}
                      onChange={(e) => setAthleteNote(e.target.value)}
                      maxLength={240}
                      placeholder="Optional note (e.g., 'Working set, felt lower back tight on rep 5')"
                      className="w-full rounded-xl border border-[#e6e4de] bg-[#fafaf8] px-4 py-2.5 text-xs text-[#141413] placeholder:text-[#989790] outline-none transition focus:border-[#141413] focus:bg-white"
                    />
                  </div>

                  {errorMessage && (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
                      {errorMessage}
                    </div>
                  )}

                  <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => runAnalysis()}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#141413] px-6 text-sm font-medium text-white transition hover:bg-[#2a2a28]"
                    >
                      {videoFile ? (
                        status.aiConfigured ? (
                          <>
                            <Sparkles className="h-4 w-4" />
                            Analyze Form
                            <ArrowRight className="h-4 w-4" />
                          </>
                        ) : (
                          <>
                            Connect AI Key to Analyze
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )
                      ) : (
                        <>
                          <Upload className="h-4 w-4" />
                          Choose Video to Start
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => runDemoWalkthrough()}
                      className="text-xs font-medium text-[#686762] underline decoration-[#d6d3cb] underline-offset-4 transition hover:text-[#141413] hover:decoration-[#141413]"
                    >
                      {videoFile
                        ? "Or preview flow with sample feedback"
                        : "Try a sample analysis →"}
                    </button>
                  </div>
                </section>
              </div>

              {/* Minimal Side Rail: Recent History */}
              <div className="space-y-5 lg:col-span-4">
                <section className="rounded-2xl border border-[#e6e4de] bg-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <History className="h-3.5 w-3.5 text-[#686762]" />
                      <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#686762]">
                        Recent Checks
                      </h2>
                    </div>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={clearHistory}
                        className="inline-flex items-center gap-1 text-[11px] text-[#8d8c86] transition hover:text-[#141413]"
                        title="Clear history"
                      >
                        <Trash2 className="h-3 w-3" />
                        Clear
                      </button>
                    )}
                  </div>

                  {history.length === 0 ? (
                    <p className="mt-3 text-xs leading-relaxed text-[#8d8c86]">
                      Your completed form checks will appear here locally for quick comparison.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#f2f1ec]">
                      {history.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => openHistoryItem(item)}
                            className="flex w-full items-center justify-between py-2.5 text-left transition hover:opacity-75"
                          >
                            <div className="min-w-0 pr-3">
                              <p className="truncate text-xs font-medium text-[#141413]">
                                {item.exerciseName ||
                                  EXERCISE_MAP[item.exerciseId]?.shortName}
                              </p>
                              <p className="text-[10px] text-[#8d8c86]">
                                {item.mode === "demo" ? "Demo · " : "Live · "}
                                {new Date(item.analyzedAt).toLocaleDateString(
                                  undefined,
                                  { month: "short", day: "numeric" },
                                )}
                              </p>
                            </div>
                            <span className="rounded-full bg-[#f5f4f0] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#141413] tabular-nums">
                              {item.overallScore}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <p className="px-1 text-[11px] leading-relaxed text-[#8d8c86]">
                  Videos are deleted from the Gemini Files API automatically after live analysis. Form tips are educational, not medical advice.
                </p>
              </div>
            </div>
          </div>
        )}

        {stage === "processing" && (
          <ProcessingScreen
            exerciseName={processingLabel}
            videoUrl={videoUrl}
            isDemo={isDemoRun}
          />
        )}

        {stage === "results" && result && (
          <ResultsView
            result={result}
            videoUrl={videoUrl}
            privateVideoUrl={status.privateVideos[result.exerciseId] ?? null}
            canReanalyze={Boolean(videoFile)}
            onReanalyzeWithExercise={(override) => runAnalysis(override)}
            onReset={resetToDashboard}
            onOpenSetup={() => setShowSetup(true)}
          />
        )}
      </main>

      <SetupModal
        open={showSetup}
        aiConfigured={status.aiConfigured}
        model={status.model}
        onClose={() => setShowSetup(false)}
      />
    </div>
  );
}
