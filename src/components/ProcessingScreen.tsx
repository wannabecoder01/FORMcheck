"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";

interface ProcessingScreenProps {
  exerciseName: string;
  videoUrl: string | null;
  isDemo: boolean;
}

const STEPS = [
  {
    id: "upload",
    label: "Preparing video clip",
    detail: "Validating format and framing",
  },
  {
    id: "posture",
    label: "Scanning posture & joint path",
    detail: "Comparing reps against exercise guidelines",
  },
  {
    id: "cues",
    label: "Drafting technique corrections",
    detail: "Prioritizing highest-impact fixes & drills",
  },
  {
    id: "media",
    label: "Matching form reference videos",
    detail: "Linking curated tutorials and coach clip slots",
  },
];

export function ProcessingScreen({
  exerciseName,
  videoUrl,
  isDemo,
}: ProcessingScreenProps) {
  const [activeStep, setActiveStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
    }, 500);

    const stepInterval = isDemo ? 750 : 2800;
    const stepTimer = window.setInterval(() => {
      setActiveStep((prev) => (prev < STEPS.length - 1 ? prev + 1 : prev));
    }, stepInterval);

    return () => {
      window.clearInterval(timer);
      window.clearInterval(stepTimer);
    };
  }, [isDemo]);

  const progress = Math.min(96, ((activeStep + 1) / STEPS.length) * 92 + (elapsed % 4));

  return (
    <div className="mx-auto max-w-xl animate-slide-up py-10">
      <div className="overflow-hidden rounded-3xl border border-[#e6e4de] bg-white p-7 shadow-[0_12px_40px_rgba(20,20,19,0.04)] sm:p-9">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#686762]">
              {isDemo ? "Preview Walkthrough" : "AI Form Analysis"}
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#141413]">
              Analyzing {exerciseName}
            </h2>
          </div>
          <span className="rounded-full border border-[#e6e4de] bg-[#f7f7f4] px-3 py-1 font-mono text-xs text-[#686762] tabular-nums">
            {elapsed}s
          </span>
        </div>

        {/* Muted video framing strip when user uploaded a clip */}
        {videoUrl && (
          <div className="relative mt-6 aspect-video w-full overflow-hidden rounded-2xl border border-[#ecebe6] bg-[#141413]">
            <video
              src={videoUrl}
              muted
              autoPlay
              loop
              playsInline
              className="h-full w-full object-contain opacity-85"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
              Inspecting movement checkpoints
            </div>
          </div>
        )}

        {/* Calm minimal progress bar */}
        <div className="mt-6 h-1 w-full overflow-hidden rounded-full bg-[#efeee9]">
          <div
            className="h-full rounded-full bg-[#141413] transition-all duration-700 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Vertical step tracker */}
        <ol className="mt-6 space-y-3.5">
          {STEPS.map((step, index) => {
            const done = index < activeStep;
            const current = index === activeStep;
            return (
              <li
                key={step.id}
                className={`flex items-start gap-3.5 rounded-2xl px-3 py-2.5 transition-colors ${
                  current ? "bg-[#f7f7f4]" : ""
                }`}
              >
                <div
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-mono transition-colors ${
                    done
                      ? "border-[#141413] bg-[#141413] text-white"
                      : current
                        ? "border-[#141413] bg-white text-[#141413]"
                        : "border-[#dfddd6] bg-white text-[#9c9b94]"
                  }`}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : current ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    `0${index + 1}`
                  )}
                </div>
                <div>
                  <p
                    className={`text-sm font-medium ${
                      done || current ? "text-[#141413]" : "text-[#8e8d87]"
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-xs text-[#7b7a74]">{step.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <p className="mt-6 text-center text-[11px] text-[#8d8c86]">
          {isDemo
            ? "Generating a sample walkthrough so you can preview the complete experience."
            : "This usually takes 10–25 seconds depending on video length."}
        </p>
      </div>
    </div>
  );
}
