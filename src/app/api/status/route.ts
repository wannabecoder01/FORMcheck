import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { EXERCISES } from "@/lib/exercises";
import type { AppStatusResponse, ExerciseId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isApiKeyConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return false;
  if (key === "your_gemini_api_key_here") return false;
  return key.length >= 10;
}

export async function GET() {
  const refDir = path.join(process.cwd(), "public", "reference-videos");
  const privateVideos = {} as Record<ExerciseId, string | null>;

  for (const exercise of EXERCISES) {
    const baseName = exercise.id;
    const candidates = [
      `${baseName}.mp4`,
      `${baseName}.webm`,
      `${baseName}.mov`,
    ];

    let foundUrl: string | null = null;
    for (const file of candidates) {
      if (fs.existsSync(path.join(refDir, file))) {
        foundUrl = `/reference-videos/${file}`;
        break;
      }
    }
    privateVideos[exercise.id] = foundUrl;
  }

  const payload: AppStatusResponse = {
    aiConfigured: isApiKeyConfigured(),
    model: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    privateVideos,
  };

  return NextResponse.json(payload);
}
