"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

interface ErrorLogRow {
  id: string;
  created_at: string;
  source: string;
  severity: string;
  error_code: string | null;
  message: string;
  context: Record<string, unknown>;
}

interface AnalysisRow {
  id: string;
  created_at: string;
  exercise_id: string;
  exercise_name: string;
  overall_score: number;
  verdict: string;
  estimated_reps: number | null;
  mode: string;
  model_used: string | null;
  video_file_name: string | null;
}

interface FeedbackRow {
  id: string;
  created_at: string;
  analysis_id: string | null;
  exercise_id: string;
  exercise_name: string;
  overall_score: number;
  rating: "good" | "bad";
  reason_tags: string[];
  note: string | null;
  model_used: string | null;
  video_file_name: string | null;
}

interface LogsResponse {
  storage: "supabase" | "memory";
  feedbackTableReady?: boolean;
  errors: ErrorLogRow[];
  analyses: AnalysisRow[];
  feedback: FeedbackRow[];
}

export default function LogsPage() {
  const [data, setData] = useState<LogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"feedback" | "errors" | "analyses">("feedback");
  const [copied, setCopied] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/logs", { cache: "no-store" });
      if (res.ok) {
        setData((await res.json()) as LogsResponse);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const badFeedback = (data?.feedback ?? []).filter((f) => f.rating === "bad");

  const copyTuningSummary = async () => {
    if (badFeedback.length === 0) return;
    const lines = [
      "FormCheck Bad Feedback Summary (use to refine src/lib/exercises.ts):",
      "",
      ...badFeedback.map(
        (f, i) =>
          `${i + 1}. ${f.exercise_name} (score ${f.overall_score}/100) — [${(f.reason_tags ?? []).join(", ") || "no tags"}] ${f.note || "(no note)"}`,
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#141413]">
      <header className="sticky top-0 z-30 border-b border-[#e8e6e0] bg-[#f7f7f4]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e4de] bg-white px-3 text-xs font-medium text-[#141413] transition hover:border-[#cfccc4]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Link>
            <span className="text-[15px] font-semibold tracking-tight">
              System Logs & Feedback
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                data?.storage === "supabase"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              <Database className="h-3 w-3" />
              {data?.storage === "supabase"
                ? "Supabase Connected"
                : "Temporary Memory"}
            </span>
            <button
              type="button"
              onClick={loadLogs}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e4de] bg-white px-3 text-xs font-medium transition hover:border-[#cfccc4] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {data?.storage === "memory" && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950">
            <strong>Supabase isn&apos;t connected yet.</strong> Logs shown below are temporary. Add{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">SUPABASE_URL</code> and{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in Vercel.
          </div>
        )}

        {data?.storage === "supabase" && data?.feedbackTableReady === false && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950">
            <strong>One quick SQL step left for permanent feedback storage:</strong> Paste the{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">analysis_feedback</code> table from{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">supabase/schema.sql</code> into your Supabase SQL Editor and click Run.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("feedback")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
                tab === "feedback"
                  ? "bg-[#141413] text-white"
                  : "border border-[#e6e4de] bg-white text-[#52514c] hover:text-[#141413]"
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              Feedback ({data?.feedback?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("errors")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
                tab === "errors"
                  ? "bg-[#141413] text-white"
                  : "border border-[#e6e4de] bg-white text-[#52514c] hover:text-[#141413]"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Errors ({data?.errors.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("analyses")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
                tab === "analyses"
                  ? "bg-[#141413] text-white"
                  : "border border-[#e6e4de] bg-white text-[#52514c] hover:text-[#141413]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Analyses ({data?.analyses.length ?? 0})
            </button>
          </div>

          {tab === "feedback" && badFeedback.length > 0 && (
            <button
              type="button"
              onClick={copyTuningSummary}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e4de] bg-white px-3 text-xs font-medium text-[#141413] transition hover:border-[#141413]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied!" : `Copy ${badFeedback.length} bad note(s)`}
            </button>
          )}
        </div>

        <section className="mt-5 space-y-3">
          {loading && !data ? (
            <div className="rounded-2xl border border-[#e6e4de] bg-white p-8 text-center text-xs text-[#7b7a74]">
              Loading logs...
            </div>
          ) : tab === "feedback" ? (
            data && data.feedback && data.feedback.length > 0 ? (
              data.feedback.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#e6e4de] bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          item.rating === "good"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-orange-200 bg-orange-50 text-orange-800"
                        }`}
                      >
                        {item.rating === "good" ? (
                          <ThumbsUp className="h-3 w-3" />
                        ) : (
                          <ThumbsDown className="h-3 w-3" />
                        )}
                        {item.rating === "good" ? "Good" : "Bad"}
                      </span>
                      <span className="text-xs font-semibold text-[#141413]">
                        {item.exercise_name}
                      </span>
                      <span className="rounded-full bg-[#f3f2ed] px-2 py-0.5 font-mono text-[10px] text-[#454440]">
                        {item.overall_score}/100
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#8d8c86]">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                  {item.reason_tags && item.reason_tags.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {item.reason_tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-[#e6e4de] bg-[#fafaf8] px-2.5 py-0.5 text-[10px] font-medium text-[#52514c]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {item.note && (
                    <p className="mt-2.5 text-sm leading-relaxed text-[#262624]">
                      {item.note}
                    </p>
                  )}
                </article>
              ))
            ) : (
              <div className="rounded-2xl border border-[#e6e4de] bg-white p-8 text-center text-xs text-[#7b7a74]">
                No feedback ratings yet. Rate any completed form check Good or Bad on the results screen — bad notes are automatically fed into future analyses.
              </div>
            )
          ) : tab === "errors" ? (
            data && data.errors.length > 0 ? (
              data.errors.map((err) => (
                <article
                  key={err.id}
                  className="rounded-2xl border border-[#e6e4de] bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-mono text-[10px] font-medium text-rose-800">
                        {err.error_code || "ERROR"}
                      </span>
                      <span className="rounded-full bg-[#f3f2ed] px-2.5 py-0.5 text-[10px] font-medium text-[#52514c]">
                        {err.source}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#8d8c86]">
                      {new Date(err.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm font-medium text-[#141413]">
                    {err.message}
                  </p>
                  {err.context && Object.keys(err.context).length > 0 && (
                    <pre className="mt-3 overflow-x-auto rounded-xl bg-[#f7f7f4] p-3 font-mono text-[11px] text-[#52514c]">
                      {JSON.stringify(err.context, null, 2)}
                    </pre>
                  )}
                </article>
              ))
            ) : (
              <div className="rounded-2xl border border-[#e6e4de] bg-white p-8 text-center text-xs text-[#7b7a74]">
                No errors logged yet.
              </div>
            )
          ) : data && data.analyses.length > 0 ? (
            data.analyses.map((item) => (
              <article
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e6e4de] bg-white p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-[#141413]">
                    {item.exercise_name}{" "}
                    <span className="font-normal text-[#7b7a74]">
                      · {item.verdict}
                    </span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#8d8c86]">
                    {item.video_file_name || "video"} · {item.model_used || item.mode} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                </div>
                <span className="rounded-full bg-[#f3f2ed] px-3 py-1 font-mono text-sm font-semibold text-[#141413]">
                  {item.overall_score}/100
                </span>
              </article>
            ))
          ) : (
            <div className="rounded-2xl border border-[#e6e4de] bg-white p-8 text-center text-xs text-[#7b7a74]">
              No analyses saved yet.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
