import { NextResponse } from "next/server";
import { fetchRecentLogs, logErrorEvent } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const data = await fetchRecentLogs();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      source?: "client" | "api_analyze" | "api_status";
      severity?: "error" | "warning" | "info";
      errorCode?: string;
      message?: string;
      context?: Record<string, unknown>;
    };

    await logErrorEvent({
      source: body.source ?? "client",
      severity: body.severity ?? "error",
      errorCode: body.errorCode ?? "CLIENT_ERROR",
      message: body.message ?? "Client-side error",
      context: {
        ...body.context,
        userAgent: request.headers.get("user-agent") ?? "unknown",
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[/api/logs POST] Failed:", err);
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
