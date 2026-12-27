import { NextResponse } from "next/server";
import { z } from "zod";
import { logErrorEvent, saveAnalysisFeedback } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FeedbackSchema = z.object({
  analysisId: z.string().max(120).nullable().optional(),
  exerciseId: z.string().min(1).max(60),
  exerciseName: z.string().min(1).max(120),
  overallScore: z.number().min(0).max(100),
  rating: z.enum(["good", "bad"]),
  reasonTags: z.array(z.string().max(40)).max(8).optional(),
  note: z.string().max(600).nullable().optional(),
  modelUsed: z.string().max(80).nullable().optional(),
  videoFileName: z.string().max(160).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = FeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid feedback payload." },
        { status: 400 },
      );
    }

    const saved = await saveAnalysisFeedback({
      analysisId: parsed.data.analysisId ?? null,
      exerciseId: parsed.data.exerciseId,
      exerciseName: parsed.data.exerciseName,
      overallScore: parsed.data.overallScore,
      rating: parsed.data.rating,
      reasonTags: parsed.data.reasonTags ?? [],
      note: parsed.data.note ?? null,
      modelUsed: parsed.data.modelUsed ?? null,
      videoFileName: parsed.data.videoFileName ?? null,
    });

    return NextResponse.json({
      ok: true,
      storage: saved.storage,
      id: saved.entry.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save feedback.";
    await logErrorEvent({
      source: "api_analyze",
      errorCode: "FEEDBACK_SAVE_ERROR",
      message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
