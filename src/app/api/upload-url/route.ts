import { NextResponse } from "next/server";
import path from "node:path";
import { logErrorEvent } from "@/lib/supabase";

export const runtime = "nodejs";

const MAX_VIDEO_BYTES = 55 * 1024 * 1024; // 55 MB cap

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

function resolveMimeType(fileName: string, mimeType: string): string | null {
  const fromHeader = mimeType?.toLowerCase().trim();
  if (fromHeader && ALLOWED_MIME_MAP[fromHeader]) {
    return ALLOWED_MIME_MAP[fromHeader];
  }
  const ext = path.extname(fileName || "").toLowerCase();
  return EXT_MIME_MAP[ext] ?? null;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        code: "API_KEY_MISSING",
        error: "GEMINI_API_KEY is not configured yet.",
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
      return NextResponse.json(
        { error: "Invalid video file size." },
        { status: 400 },
      );
    }

    if (fileSizeBytes > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        {
          error: `Video is larger than 55 MB (${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB). Trim it to 5–20 seconds.`,
        },
        { status: 400 },
      );
    }

    const mimeType = resolveMimeType(fileName, String(body.mimeType || ""));
    if (!mimeType) {
      return NextResponse.json(
        { error: "Unsupported video format. Please use MP4, MOV, or WebM." },
        { status: 400 },
      );
    }

    // Ask Gemini Files API for a one-time resumable upload URL.
    // The browser uploads video bytes straight to Google, bypassing Vercel's 4.5 MB limit,
    // while GEMINI_API_KEY stays strictly on the server.
    const startRes = await fetch(
      "https://generativelanguage.googleapis.com/upload/v1beta/files",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "X-Goog-Upload-Protocol": "resumable",
          "X-Goog-Upload-Command": "start",
          "X-Goog-Upload-Header-Content-Length": String(fileSizeBytes),
          "X-Goog-Upload-Header-Content-Type": mimeType,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          file: { display_name: fileName },
        }),
      },
    );

    const uploadUrl = startRes.headers.get("x-goog-upload-url");
    if (!startRes.ok || !uploadUrl) {
      const errText = await startRes.text();
      await logErrorEvent({
        source: "api_analyze",
        errorCode: `UPLOAD_URL_HTTP_${startRes.status}`,
        message: errText.slice(0, 400) || "Failed to initialize resumable upload URL.",
        context: { fileName, fileSizeBytes, mimeType },
      });
      return NextResponse.json(
        { error: "Could not prepare video upload. Please try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({ uploadUrl, mimeType });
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
