"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, AlertTriangle, CheckCircle2, Database, RefreshCw } from "lucide-react";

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

interface LogsResponse {
  storage: "supabase" | "memory";
  errors: ErrorLogRow[];
  analyses: AnalysisRow[];
}

export default function LogsPage() {
  const [data, setData] = useState<LogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"errors" | "analyses">("errors");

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
              System Logs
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
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950">
            <strong>Supabase isn&apos;t connected yet.</strong> Logs shown below are temporary and reset when Vercel restarts. Add{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">SUPABASE_URL</code> and{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">SUPABASE_SERVICE_ROLE_KEY</code> in Vercel + run{" "}
            <code className="rounded bg-white/70 px-1 py-0.5 font-mono">supabase/schema.sql</code> to persist logs forever.
          </div>
        )}

        <div className="flex items-center gap-2">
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

        <section className="mt-5 space-y-3">
          {loading && !data ? (
            <div className="rounded-2xl border border-[#e6e4de] bg-white p-8 text-center text-xs text-[#7b7a74]">
              Loading logs...
            </div>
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
