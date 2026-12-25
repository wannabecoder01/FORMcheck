"use client";

import { X, CheckCircle2, KeyRound, Film, FileCode2, ExternalLink } from "lucide-react";

interface SetupModalProps {
  open: boolean;
  aiConfigured: boolean;
  model: string;
  onClose: () => void;
}

export function SetupModal({
  open,
  aiConfigured,
  model,
  onClose,
}: SetupModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#e6e4de] bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#686762]">
              Iteration 1 Setup
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#141413]">
              Connect Live AI & Your Clips
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e6e4de] text-[#686762] transition hover:bg-[#f7f7f4] hover:text-[#141413]"
            aria-label="Close setup guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#ecebe6] bg-[#fafaf8] px-4 py-3 text-xs">
          {aiConfigured ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="text-[#141413]">
                <strong>Live AI is active</strong> using{" "}
                <code className="font-mono">{model}</code>. Upload any short workout video to analyze real frames!
              </span>
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4 shrink-0 text-amber-600" />
              <span className="text-[#454440]">
                Currently in <strong>Preview Mode</strong>. Add your free Gemini API key to switch on real video analysis.
              </span>
            </>
          )}
        </div>

        <ol className="mt-6 space-y-5 text-sm">
          <li className="flex gap-3.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#141413] font-mono text-xs text-white">
              1
            </div>
            <div>
              <h3 className="font-semibold text-[#141413]">
                Get a free Gemini API key
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#686762]">
                Sign in to Google AI Studio and click <em>Create API key</em>. Free tier is plenty for building and testing Iteration 1.
              </p>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#141413] underline underline-offset-4"
              >
                Open Google AI Studio
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </li>

          <li className="flex gap-3.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#141413] font-mono text-xs text-white">
              2
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-[#141413]">
                Paste it into <code className="font-mono text-xs">.env.local</code>
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#686762]">
                Copy <code className="font-mono text-[11px]">.env.example</code> to{" "}
                <code className="font-mono text-[11px]">.env.local</code> inside the{" "}
                <code className="font-mono text-[11px]">formcheck</code> folder and restart{" "}
                <code className="font-mono text-[11px]">npm run dev</code>:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-[#141413] p-3 font-mono text-[11px] text-[#f4f3ee]">
{`GEMINI_API_KEY=AIza...your_key_here
GEMINI_MODEL=gemini-3.8-flash`}
              </pre>
            </div>
          </li>

          <li className="flex gap-3.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f0efe9] font-mono text-xs text-[#141413]">
              3
            </div>
            <div>
              <h3 className="flex items-center gap-1.5 font-semibold text-[#141413]">
                <Film className="h-3.5 w-3.5" />
                Optional: Add your own private coach videos
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#686762]">
                Drop <code className="font-mono text-[11px]">bicep-curl.mp4</code>,{" "}
                <code className="font-mono text-[11px]">squat.mp4</code>,{" "}
                <code className="font-mono text-[11px]">push-up.mp4</code>, etc. into{" "}
                <code className="font-mono text-[11px]">public/reference-videos/</code>. The app automatically detects and plays them.
              </p>
            </div>
          </li>

          <li className="flex gap-3.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f0efe9] font-mono text-xs text-[#141413]">
              4
            </div>
            <div>
              <h3 className="flex items-center gap-1.5 font-semibold text-[#141413]">
                <FileCode2 className="h-3.5 w-3.5" />
                Customize coaching rules & YouTube links
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#686762]">
                All 5 exercises, AI rules, and curated YouTube tutorial IDs live in one easy file:{" "}
                <code className="font-mono text-[11px]">src/lib/exercises.ts</code>.
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-7 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#141413] px-5 py-2 text-xs font-medium text-white transition hover:bg-[#2a2a28]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
