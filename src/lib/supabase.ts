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

export interface FeedbackEntry {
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

// Lightweight in-memory fallback when Supabase env vars or feedback table aren't set yet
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
  __formcheckMemoryFeedback?: FeedbackEntry[];
};

const memoryErrors = (globalLogs.__formcheckMemoryErrorLogs ??= []);
const memoryAnalyses = (globalLogs.__formcheckMemoryAnalyses ??= []);
const memoryFeedback = (globalLogs.__formcheckMemoryFeedback ??= []);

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

export async function saveAnalysisFeedback(input: {
  analysisId?: string | null;
  exerciseId: string;
  exerciseName: string;
  overallScore: number;
  rating: "good" | "bad";
  reasonTags?: string[];
  note?: string | null;
  modelUsed?: string | null;
  videoFileName?: string | null;
}): Promise<{ storage: "supabase" | "memory"; entry: FeedbackEntry }> {
  const cleanTags = (input.reasonTags ?? [])
    .map((t) => String(t).trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 8);
  const cleanNote = input.note ? String(input.note).trim().slice(0, 600) : null;

  const entry: FeedbackEntry = {
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    analysis_id: input.analysisId ? String(input.analysisId).slice(0, 120) : null,
    exercise_id: String(input.exerciseId).slice(0, 60),
    exercise_name: String(input.exerciseName).slice(0, 120),
    overall_score: Math.max(0, Math.min(100, Math.round(input.overallScore))),
    rating: input.rating,
    reason_tags: cleanTags,
    note: cleanNote,
    model_used: input.modelUsed ? String(input.modelUsed).slice(0, 80) : null,
    video_file_name: input.videoFileName ? String(input.videoFileName).slice(0, 160) : null,
  };

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("analysis_feedback")
        .insert({
          analysis_id: entry.analysis_id,
          exercise_id: entry.exercise_id,
          exercise_name: entry.exercise_name,
          overall_score: entry.overall_score,
          rating: entry.rating,
          reason_tags: entry.reason_tags,
          note: entry.note,
          model_used: entry.model_used,
          video_file_name: entry.video_file_name,
        })
        .select("*")
        .single();

      if (!error && data) {
        return { storage: "supabase", entry: data as FeedbackEntry };
      }
      console.error("[FormCheck:supabase] Failed to insert analysis_feedback:", error?.message);
    } catch (err) {
      console.error("[FormCheck:supabase] Feedback insert exception:", err);
    }
  }

  memoryFeedback.unshift(entry);
  if (memoryFeedback.length > 100) memoryFeedback.length = 100;
  return { storage: "memory", entry };
}

/**
 * Pulls recent 'bad' feedback entries with tags/notes so the live Gemini prompt
 * automatically avoids repeating past scoring or cue mistakes.
 * Kept short (max 8 notes) so the prompt stays fast and focused.
 *
 * NOTE for future multi-user launch: lock this query to an `is_owner = true` column
 * so regular customers can rate Good/Bad without altering global model behavior.
 */
export async function fetchRecentTuningNotes(): Promise<FeedbackEntry[]> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("analysis_feedback")
        .select("*")
        .eq("rating", "bad")
        .order("created_at", { ascending: false })
        .limit(8);

      if (!error && data) {
        return (data as FeedbackEntry[]).filter(
          (row) => (row.note && row.note.trim().length > 0) || (row.reason_tags?.length ?? 0) > 0,
        );
      }
    } catch {
      // Table may not exist yet; gracefully return memory fallback
    }
  }

  return memoryFeedback
    .filter(
      (row) =>
        row.rating === "bad" &&
        ((row.note && row.note.trim().length > 0) || (row.reason_tags?.length ?? 0) > 0),
    )
    .slice(0, 8);
}

export async function fetchRecentLogs() {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const [errorsRes, analysesRes, feedbackRes] = await Promise.all([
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
      supabase
        .from("analysis_feedback")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (!errorsRes.error && !analysesRes.error) {
      const feedbackReady = !feedbackRes.error;
      return {
        storage: "supabase" as const,
        feedbackTableReady: feedbackReady,
        errors: (errorsRes.data ?? []) as ErrorLogEntry[],
        analyses: analysesRes.data ?? [],
        feedback: feedbackReady
          ? ((feedbackRes.data ?? []) as FeedbackEntry[])
          : memoryFeedback,
      };
    }
  }

  return {
    storage: "memory" as const,
    feedbackTableReady: false,
    errors: memoryErrors,
    analyses: memoryAnalyses,
    feedback: memoryFeedback,
  };
}
