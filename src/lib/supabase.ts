import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FormAnalysisResult } from "./types";

export interface ErrorLogEntry {
  id: string;
  created_at: string;
  source: "client" | "api_analyze" | "api_status";
  severity: "error" | "warning" | "info";
  error_code: string | null;
  message: string;
  context: Record<string, unknown>;
}

// Lightweight in-memory fallback when Supabase env vars aren't configured yet
const globalLogs = globalThis as typeof globalThis & {
  __formcheckMemoryErrorLogs?: ErrorLogEntry[];
  __formcheckMemoryAnalyses?: Array<{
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
  }>;
};

const memoryErrors = (globalLogs.__formcheckMemoryErrorLogs ??= []);
const memoryAnalyses = (globalLogs.__formcheckMemoryAnalyses ??= []);

function normalizeSupabaseUrl(raw: string): string {
  return raw.trim().replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
}

export function isSupabaseConfigured(): boolean {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL ?? "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && key && url.startsWith("https://") && key.length >= 20);
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  return createClient(
    normalizeSupabaseUrl(process.env.SUPABASE_URL!),
    process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}

export async function logErrorEvent(input: {
  source: ErrorLogEntry["source"];
  severity?: ErrorLogEntry["severity"];
  errorCode?: string | null;
  message: string;
  context?: Record<string, unknown>;
}): Promise<void> {
  const entry: ErrorLogEntry = {
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    source: input.source,
    severity: input.severity ?? "error",
    error_code: input.errorCode ?? null,
    message: String(input.message || "Unknown error").slice(0, 1500),
    context: input.context ?? {},
  };

  // Always keep a copy in server console logs (visible in Vercel Logs too)
  console.error(`[FormCheck:${entry.source}]`, entry.error_code ?? "", entry.message, entry.context);

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { error } = await supabase.from("error_logs").insert({
        source: entry.source,
        severity: entry.severity,
        error_code: entry.error_code,
        message: entry.message,
        context: entry.context,
      });
      if (!error) return;
      console.error("[FormCheck:supabase] Failed to insert error_logs:", error.message);
    } catch (err) {
      console.error("[FormCheck:supabase] Insert exception:", err);
    }
  }

  // Fallback to bounded in-memory buffer
  memoryErrors.unshift(entry);
  if (memoryErrors.length > 50) memoryErrors.length = 50;
}

export async function saveFormAnalysis(result: FormAnalysisResult): Promise<void> {
  const record = {
    exercise_id: result.exerciseId,
    exercise_name: result.exerciseName,
    overall_score: result.overallScore,
    verdict: result.verdict,
    estimated_reps: result.estimatedReps,
    mode: result.mode,
    model_used: result.modelUsed ?? null,
    video_file_name: result.videoFileName ?? null,
    joint_check: result.jointCheck,
    corrections: result.corrections,
    summary: result.summary,
    next_session_focus: result.nextSessionFocus,
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { error } = await supabase.from("form_analyses").insert(record);
      if (!error) return;
      console.error("[FormCheck:supabase] Failed to insert form_analyses:", error.message);
    } catch (err) {
      console.error("[FormCheck:supabase] Analysis insert exception:", err);
    }
  }

  memoryAnalyses.unshift({
    id: result.id,
    created_at: result.analyzedAt,
    exercise_id: result.exerciseId,
    exercise_name: result.exerciseName,
    overall_score: result.overallScore,
    verdict: result.verdict,
    estimated_reps: result.estimatedReps,
    mode: result.mode,
    model_used: result.modelUsed ?? null,
    video_file_name: result.videoFileName ?? null,
  });
  if (memoryAnalyses.length > 50) memoryAnalyses.length = 50;
}

export async function fetchRecentLogs() {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const [errorsRes, analysesRes] = await Promise.all([
      supabase
        .from("error_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("form_analyses")
        .select("id, created_at, exercise_id, exercise_name, overall_score, verdict, estimated_reps, mode, model_used, video_file_name")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (!errorsRes.error && !analysesRes.error) {
      return {
        storage: "supabase" as const,
        errors: (errorsRes.data ?? []) as ErrorLogEntry[],
        analyses: analysesRes.data ?? [],
      };
    }
  }

  return {
    storage: "memory" as const,
    errors: memoryErrors,
    analyses: memoryAnalyses,
  };
}
