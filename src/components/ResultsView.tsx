"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Film,
  PlayCircle,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
  AlertTriangle,
  Info,
  Target,
  Clock,
} from "lucide-react";
import { EXERCISES, EXERCISE_MAP, matchVideoForCorrection } from "@/lib/exercises";
import type { CorrectionSeverity, FormAnalysisResult } from "@/lib/types";

interface ResultsViewProps {
  result: FormAnalysisResult;
  videoUrl: string | null;
  privateVideoUrl: string | null;
  canReanalyze?: boolean;
  onReanalyzeWithExercise?: (exerciseNameOrId: string) => void;
  onReset: () => void;
  onOpenSetup: () => void;
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 80 ? "#15803d" : clamped >= 60 ? "#c2410c" : "#b91c1c";

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 88 88">
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="#ecebe6"
          strokeWidth="6"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl font-semibold tracking-tight text-[#141413] tabular-nums">
          {clamped}
        </span>
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#7b7a74]">
          / 100
        </span>
      </div>
    </div>
  );
}

function severityMeta(severity: CorrectionSeverity) {
  switch (severity) {
    case "high":
      return {
        label: "High impact",
        badgeClass: "border-orange-200 bg-orange-50 text-orange-800",
        dotClass: "bg-orange-500",
      };
    case "medium":
      return {
        label: "Medium",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
        dotClass: "bg-amber-500",
      };
    default:
      return {
        label: "Fine-tune",
        badgeClass: "border-[#e0dfd9] bg-[#f5f4f0] text-[#52514c]",
        dotClass: "bg-[#686762]",
      };
  }
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ResultsView({
  result,
  videoUrl,
  privateVideoUrl,
  canReanalyze = false,
  onReanalyzeWithExercise,
  onReset,
  onOpenSetup,
}: ResultsViewProps) {
  const exercise = EXERCISE_MAP[result.exerciseId];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const referenceSectionRef = useRef<HTMLElement | null>(null);
  const [selectedRefVideoId, setSelectedRefVideoId] = useState<string>(
    () => {
      const first = result.corrections[0];
      return first
        ? matchVideoForCorrection(
            exercise,
            `${first.title} ${first.bodyArea} ${first.observation}`,
            first.matchedVideoId,
          ).id
        : exercise.referenceVideos[0].id;
    },
  );
  const [mediaTab, setMediaTab] = useState<"youtube" | "private">(
    privateVideoUrl ? "private" : "youtube",
  );
  const [localCoachUrl, setLocalCoachUrl] = useState<string | null>(null);
  const [localCoachName, setLocalCoachName] = useState<string | null>(null);
  const [showExerciseFix, setShowExerciseFix] = useState<boolean>(
    Boolean(
      result.needsExerciseConfirmation || result.detectionConfidence === "low",
    ),
  );
  const [manualExerciseInput, setManualExerciseInput] = useState("");
  const [feedbackRating, setFeedbackRating] = useState<"good" | "bad" | null>(null);
  const [feedbackTags, setFeedbackTags] = useState<string[]>([]);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSaved, setFeedbackSaved] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const FEEDBACK_TAGS_BAD = [
    "Score too high",
    "Score too low",
    "Wrong exercise",
    "Missed flaw",
    "Tempo off",
    "Wrong cue",
  ];

  const toggleFeedbackTag = (tag: string) => {
    setFeedbackTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const submitFeedback = async (ratingOverride?: "good" | "bad") => {
    const ratingToSend = ratingOverride ?? feedbackRating;
    if (!ratingToSend) return;
    setFeedbackSubmitting(true);
    setFeedbackError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysisId: result.id,
          exerciseId: result.exerciseId,
          exerciseName: result.exerciseName,
          overallScore: result.overallScore,
          rating: ratingToSend,
          reasonTags: ratingToSend === "bad" ? feedbackTags : [],
          note: feedbackNote.trim() || null,
          modelUsed: result.modelUsed ?? null,
          videoFileName: result.videoFileName,
        }),
      });
      if (!res.ok) {
        throw new Error("Could not save feedback. Please try again.");
      }
      setFeedbackSaved(true);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : "Could not save feedback.",
      );
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const activeRefVideo =
    exercise.referenceVideos.find((v) => v.id === selectedRefVideoId) ??
    exercise.referenceVideos[0];

  const effectivePrivateUrl = localCoachUrl ?? privateVideoUrl;

  const jumpToTimestamp = (seconds: number | null) => {
    if (seconds === null || !videoRef.current) return;
    videoRef.current.currentTime = seconds;
    videoRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    videoRef.current.play().catch(() => {});
  };

  const watchFixVideo = (videoId: string) => {
    setMediaTab("youtube");
    setSelectedRefVideoId(videoId);
    referenceSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleLoadLocalCoachVideo = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (localCoachUrl) {
      URL.revokeObjectURL(localCoachUrl);
    }
    setLocalCoachUrl(URL.createObjectURL(file));
    setLocalCoachName(file.name);
    setMediaTab("private");
  };

  const youtubeShortsUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    exercise.shortsSearchQuery,
  )}`;
  const instagramReelsUrl = `https://www.google.com/search?q=${encodeURIComponent(
    `site:instagram.com/reel ${exercise.reelsSearchQuery}`,
  )}`;

  return (
    <div className="animate-slide-up space-y-6 pb-16">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 rounded-full border border-[#e6e4de] bg-white px-4 py-2 text-xs font-medium text-[#141413] transition hover:border-[#cfccc4] hover:bg-[#fafaf8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Analyze another clip
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e4de] bg-white px-3 py-1 font-medium text-[#141413]">
            {result.exerciseName}
          </span>
          {canReanalyze && onReanalyzeWithExercise && (
            <button
              type="button"
              onClick={() => setShowExerciseFix((v) => !v)}
              className="rounded-full border border-[#e6e4de] bg-[#fafaf8] px-3 py-1 text-[11px] font-medium text-[#52514c] transition hover:border-[#141413] hover:text-[#141413]"
            >
              Wrong exercise?
            </button>
          )}
          {result.reusedCachedResult && (
            <span
              className="rounded-full border border-[#e0dfd9] bg-[#f5f4f0] px-2.5 py-1 text-[10px] font-medium text-[#52514c]"
              title="Exact same clip uploaded again — showing the same consistent score."
            >
              Consistent score
            </span>
          )}
          {result.mode === "live" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-800">
              <Sparkles className="h-3 w-3" />
              Live AI · {result.modelUsed || "Gemini"}
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenSetup}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-900 transition hover:bg-amber-100"
            >
              <Info className="h-3 w-3" />
              Demo Preview · Add API key for live AI
            </button>
          )}
        </div>
      </div>

      {/* Inline workaround when AI couldn't identify the exercise or guessed wrong */}
      {showExerciseFix && canReanalyze && onReanalyzeWithExercise && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
          <p className="text-xs font-semibold text-[#141413]">
            {result.needsExerciseConfirmation || result.detectionConfidence === "low"
              ? "We weren't 100% sure which exercise this is — tell us so we can grade it accurately:"
              : "Wrong exercise detected? Tell us the right one to re-analyze this clip:"}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {EXERCISES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onReanalyzeWithExercise(ex.id)}
                className="rounded-full border border-[#dfd9c7] bg-white px-3 py-1 text-[11px] font-medium text-[#141413] transition hover:border-[#141413]"
              >
                {ex.shortName}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = manualExerciseInput.trim();
              if (!trimmed) return;
              onReanalyzeWithExercise(trimmed);
            }}
            className="mt-3 flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={manualExerciseInput}
              onChange={(e) => setManualExerciseInput(e.target.value)}
              placeholder="Or type any exercise name (e.g., Incline Dumbbell Press, Hammer Curl)..."
              className="flex-1 rounded-xl border border-[#dfd9c7] bg-white px-3.5 py-2 text-xs text-[#141413] outline-none focus:border-[#141413]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#141413] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#2a2a28]"
            >
              Re-analyze
            </button>
          </form>
        </section>
      )}

      {/* Summary Banner */}
      <section className="rounded-3xl border border-[#e6e4de] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center">
          <ScoreRing score={result.overallScore} />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[#141413] sm:text-3xl">
                {result.verdict}
              </h1>
              {result.estimatedReps !== null && (
                <span className="rounded-full bg-[#f3f2ed] px-2.5 py-0.5 font-mono text-xs text-[#454440]">
                  ~{result.estimatedReps} reps detected
                </span>
              )}
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52514c]">
              {result.summary}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#686762]">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-orange-600" />
                {result.corrections.length}{" "}
                {result.corrections.length === 1 ? "correction" : "corrections"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {result.strengths.length} strengths
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5 text-[#141413]" />
                Next focus: <strong className="font-medium text-[#141413]">{result.nextSessionFocus}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Joint Focus Strip: Elbows · Knees · Back */}
      {result.jointCheck && (
        <section className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { key: "elbows", label: "Elbows", item: result.jointCheck.elbows },
              { key: "knees", label: "Knees", item: result.jointCheck.knees },
              { key: "back", label: "Back & Spine", item: result.jointCheck.back },
            ] as const
          ).map(({ key, label, item }) => {
            const pillClass =
              item.status === "good"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : item.status === "watch"
                  ? "border-orange-200 bg-orange-50 text-orange-800"
                  : "border-[#e6e4de] bg-[#f5f4f0] text-[#686762]";
            const pillLabel =
              item.status === "good"
                ? "Good"
                : item.status === "watch"
                  ? "Fix needed"
                  : "Not in frame";
            return (
              <div
                key={key}
                className="rounded-2xl border border-[#e6e4de] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[#141413]">
                    {label}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${pillClass}`}
                  >
                    {pillLabel}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#52514c]">
                  {item.note}
                </p>
              </div>
            );
          })}
        </section>
      )}

      {/* Main 2-column Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: User Clip + Strengths */}
        <div className="space-y-6 lg:col-span-5">
          <section className="overflow-hidden rounded-2xl border border-[#e6e4de] bg-white">
            <div className="flex items-center justify-between border-b border-[#f0efe9] px-5 py-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#686762]">
                Your Upload
              </h2>
              <span className="truncate font-mono text-[11px] text-[#8d8c86]">
                {result.videoFileName}
              </span>
            </div>
            {videoUrl ? (
              <div className="bg-[#141413]">
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  playsInline
                  className="aspect-video w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center bg-[#f5f4f0] px-6 text-center">
                <Film className="h-7 w-7 text-[#9c9b94]" />
                <p className="mt-2 text-xs font-medium text-[#454440]">
                  No video attached for this saved preview
                </p>
                <p className="mt-1 text-[11px] text-[#7b7a74]">
                  Upload your own clip on the dashboard to review timestamps side by side.
                </p>
              </div>
            )}
            <div className="px-5 py-3 text-[11px] leading-relaxed text-[#7b7a74]">
              {result.cameraQualityNote}
            </div>
          </section>

          <section className="rounded-2xl border border-[#e6e4de] bg-white p-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#686762]">
              What You Did Well
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {result.strengths.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-[#2f2f2c]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right: Corrections */}
        <div className="lg:col-span-7">
          <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#686762]">
                Corrections To Make
              </h2>
              <span className="text-[11px] text-[#8d8c86]">
                Ordered by priority
              </span>
            </div>

            {result.corrections.map((correction, index) => {
              const meta = severityMeta(correction.severity);
              const matchedVideo = matchVideoForCorrection(
                exercise,
                `${correction.title} ${correction.bodyArea} ${correction.observation}`,
                correction.matchedVideoId,
              );

              return (
                <article
                  key={correction.id}
                  className="rounded-2xl border border-[#e6e4de] bg-white p-5 transition hover:border-[#d5d2ca]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f4f3ee] font-mono text-[11px] font-medium text-[#141413]">
                        {index + 1}
                      </span>
                      <div>
                        <h3 className="text-base font-semibold tracking-tight text-[#141413]">
                          {correction.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#7b7a74]">
                          {correction.bodyArea}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {correction.timestampSeconds !== null && videoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            jumpToTimestamp(correction.timestampSeconds)
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-[#e6e4de] bg-[#fafaf8] px-2.5 py-0.5 font-mono text-[11px] text-[#141413] transition hover:border-[#141413]"
                        >
                          <Clock className="h-3 w-3" />
                          {formatSeconds(correction.timestampSeconds)}
                        </button>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5 pl-9 text-sm leading-relaxed">
                    <p className="text-[#595853]">
                      <span className="font-medium text-[#141413]">Spotted:</span>{" "}
                      {correction.observation}
                    </p>
                    <p className="text-[#262624]">
                      <span className="font-medium text-[#166534]">Fix:</span>{" "}
                      {correction.howToFix}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f7f7f4] px-3.5 py-2.5 text-xs text-[#454440]">
                      <span>
                        <strong className="font-medium text-[#141413]">
                          Quick drill:
                        </strong>{" "}
                        {correction.drill}
                      </span>
                      <button
                        type="button"
                        onClick={() => watchFixVideo(matchedVideo.id)}
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-[#141413] underline decoration-[#cfccc4] underline-offset-4 transition hover:decoration-[#141413]"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        Watch form
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      </div>

      {/* Reference Form Media Hub (YouTube + Private Coach Clip + Shorts/Reels Links) */}
      <section
        ref={referenceSectionRef}
        className="rounded-3xl border border-[#e6e4de] bg-white p-6 sm:p-8"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#f0efe9] pb-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#686762]">
              Corrected Form Reference
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#141413]">
              How to perform the {exercise.shortName}
            </h2>
          </div>

          <div className="inline-flex rounded-full border border-[#e6e4de] bg-[#f7f7f4] p-1">
            <button
              type="button"
              onClick={() => setMediaTab("youtube")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                mediaTab === "youtube"
                  ? "bg-white text-[#141413] shadow-xs"
                  : "text-[#686762] hover:text-[#141413]"
              }`}
            >
              YouTube Tutorials
            </button>
            <button
              type="button"
              onClick={() => setMediaTab("private")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                mediaTab === "private"
                  ? "bg-white text-[#141413] shadow-xs"
                  : "text-[#686762] hover:text-[#141413]"
              }`}
            >
              Private Coach Video
              {effectivePrivateUrl && (
                <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
              )}
            </button>
          </div>
        </div>

        {mediaTab === "youtube" ? (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="aspect-video overflow-hidden rounded-2xl border border-[#ecebe6] bg-[#141413]">
                <iframe
                  key={activeRefVideo.youtubeId}
                  src={`https://www.youtube-nocookie.com/embed/${activeRefVideo.youtubeId}?rel=0&modestbranding=1`}
                  title={activeRefVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#686762]">
                <span>
                  <strong className="font-medium text-[#141413]">
                    {activeRefVideo.channel}
                  </strong>{" "}
                  · {activeRefVideo.title}
                </span>
                <a
                  href={`https://www.youtube.com/watch?v=${activeRefVideo.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#141413] hover:underline"
                >
                  Open on YouTube
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-5 lg:col-span-4">
              <div className="space-y-2.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#7b7a74]">
                  Switch tutorial
                </p>
                {exercise.referenceVideos.map((vid) => {
                  const selected = vid.id === activeRefVideo.id;
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => setSelectedRefVideoId(vid.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition ${
                        selected
                          ? "border-[#141413] bg-[#fafaf8]"
                          : "border-[#e6e4de] bg-white hover:border-[#cfccc4]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#f0efe9] px-2 py-0.5 text-[10px] font-medium text-[#454440]">
                          {vid.focusTag}
                        </span>
                        <span className="text-[10px] text-[#8d8c86]">
                          {vid.channel}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-semibold text-[#141413]">
                        {vid.title}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#686762]">
                        {vid.summary}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-[#ecebe6] bg-[#f7f7f4] p-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#686762]">
                  More Short-Form Demos
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <a
                    href={youtubeShortsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e0dfd9] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] transition hover:border-[#141413]"
                  >
                    YouTube Shorts
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={instagramReelsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#e0dfd9] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] transition hover:border-[#141413]"
                  >
                    Instagram Reels
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[#7b7a74]">
                  Opens live Shorts & Reels search directly — reliable without broken scraping or embed blocks.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-6">
            {effectivePrivateUrl ? (
              <div className="space-y-3">
                <div className="aspect-video overflow-hidden rounded-2xl border border-[#ecebe6] bg-[#141413]">
                  <video
                    src={effectivePrivateUrl}
                    controls
                    playsInline
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#686762]">
                  <span>
                    {localCoachName
                      ? `Loaded locally: ${localCoachName}`
                      : `Serving private clip: /reference-videos/${exercise.privateVideoFilename}`}
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#141413] hover:underline">
                    <Upload className="h-3.5 w-3.5" />
                    Swap clip temporarily
                    <input
                      type="file"
                      accept="video/*"
                      onChange={handleLoadLocalCoachVideo}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#d8d6ce] bg-[#fafaf8] px-6 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#e6e4de] bg-white">
                  <Film className="h-5 w-5 text-[#141413]" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-[#141413]">
                  No private coach video added yet for {exercise.shortName}
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#686762]">
                  To permanently show your own corrected-form video here, drop an MP4 named{" "}
                  <code className="rounded bg-[#efeee9] px-1.5 py-0.5 font-mono text-[11px] text-[#141413]">
                    public/reference-videos/{exercise.privateVideoFilename}
                  </code>{" "}
                  — FormCheck detects it automatically.
                </p>
                <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#141413] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#2a2a28]">
                  <Upload className="h-3.5 w-3.5" />
                  Preview a private clip now
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleLoadLocalCoachVideo}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Minimal Feedback Loop Card (customers see Good/Bad + optional note; no tuning controls exposed) */}
      <section className="rounded-3xl border border-[#e6e4de] bg-white p-6 sm:p-7">
        {feedbackSaved ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#141413]">
              <Check className="h-4 w-4 text-emerald-600" />
              Feedback saved — future analyses will use this to improve.
            </div>
            <span className="rounded-full bg-[#f3f2ed] px-3 py-1 text-xs font-medium text-[#52514c]">
              Rated {feedbackRating === "good" ? "Good" : "Bad"}
            </span>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#141413]">
                  Was this form check accurate?
                </h2>
                <p className="mt-0.5 text-xs text-[#686762]">
                  Your rating helps improve future scoring and coaching cues.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackRating("good");
                    setFeedbackTags([]);
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition ${
                    feedbackRating === "good"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-[#e6e4de] bg-[#fafaf8] text-[#141413] hover:border-[#141413]"
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  Good
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackRating("bad")}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-medium transition ${
                    feedbackRating === "bad"
                      ? "border-[#141413] bg-[#141413] text-white"
                      : "border-[#e6e4de] bg-[#fafaf8] text-[#141413] hover:border-[#141413]"
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  Bad
                </button>
              </div>
            </div>

            {feedbackRating && (
              <div className="mt-4 space-y-3 border-t border-[#f0efe9] pt-4">
                {feedbackRating === "bad" && (
                  <div className="flex flex-wrap gap-1.5">
                    {FEEDBACK_TAGS_BAD.map((tag) => {
                      const active = feedbackTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleFeedbackTag(tag)}
                          className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                            active
                              ? "border-[#141413] bg-[#141413] text-white"
                              : "border-[#e6e4de] bg-[#fafaf8] text-[#52514c] hover:border-[#141413]"
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    maxLength={400}
                    placeholder={
                      feedbackRating === "bad"
                        ? "Optional note: what should the AI have caught or scored differently?"
                        : "Optional note (e.g., 'Caught my elbow flare accurately!')"
                    }
                    className="flex-1 rounded-xl border border-[#e6e4de] bg-[#fafaf8] px-3.5 py-2 text-xs text-[#141413] outline-none transition focus:border-[#141413] focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={feedbackSubmitting}
                    onClick={() => submitFeedback()}
                    className="rounded-xl bg-[#141413] px-5 py-2 text-xs font-medium text-white transition hover:bg-[#2a2a28] disabled:opacity-60"
                  >
                    {feedbackSubmitting ? "Saving..." : "Save feedback"}
                  </button>
                </div>

                {feedbackError && (
                  <p className="text-xs text-rose-700">{feedbackError}</p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
