"use client";

import { useState } from "react";
import { SlidersHorizontal, Check } from "lucide-react";
import { calculateBmi } from "@/lib/bmi";
import type { BodyMetrics } from "@/lib/types";

interface BmiCardProps {
  metrics: BodyMetrics;
  onChange: (next: BodyMetrics) => void;
}

const GOALS: BodyMetrics["goal"][] = [
  "Build Muscle",
  "Fat Loss",
  "Athletic Form",
  "Boxing Conditioning",
];

export function BmiCard({ metrics, onChange }: BmiCardProps) {
  const [editing, setEditing] = useState(false);
  const bmi = calculateBmi(metrics.heightCm, metrics.weightKg);

  return (
    <section className="rounded-2xl border border-[#e6e4de] bg-white p-5 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#686762]">
            Body Metrics
          </p>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold tracking-tight text-[#141413] tabular-nums">
              {bmi.value.toFixed(1)}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${bmi.toneClass}`}
            >
              {bmi.category}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e6e4de] bg-[#f7f7f4] px-3 text-xs font-medium text-[#141413] transition hover:border-[#cfccc4] hover:bg-[#efeee9]"
        >
          {editing ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Done
            </>
          ) : (
            <>
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Edit
            </>
          )}
        </button>
      </div>

      {/* Minimal BMI spectrum track */}
      <div className="mt-4">
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#efeee9]">
          <div
            className="absolute inset-0 opacity-85"
            style={{
              background:
                "linear-gradient(90deg, #93c5fd 0%, #6ee7b7 24%, #6ee7b7 44%, #fcd34d 64%, #fca5a5 100%)",
            }}
          />
        </div>
        <div className="relative h-3">
          <div
            className="absolute top-[-9px] h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-[#141413] shadow-sm transition-all duration-300"
            style={{ left: `${bmi.markerPercent}%` }}
          />
        </div>
        <div className="flex justify-between text-[10px] font-mono text-[#8d8c86]">
          <span>15</span>
          <span>18.5</span>
          <span>25</span>
          <span>30</span>
          <span>38</span>
        </div>
      </div>

      {editing ? (
        <div className="mt-4 space-y-3 border-t border-[#f0efe9] pt-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-medium text-[#686762]">
                Height (cm)
              </span>
              <input
                type="number"
                min={100}
                max={250}
                value={metrics.heightCm}
                onChange={(e) =>
                  onChange({
                    ...metrics,
                    heightCm: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded-xl border border-[#e6e4de] bg-[#fafaf8] px-3 py-2 font-mono text-sm text-[#141413] outline-none transition focus:border-[#141413]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[#686762]">
                Weight (kg)
              </span>
              <input
                type="number"
                min={30}
                max={250}
                step={0.5}
                value={metrics.weightKg}
                onChange={(e) =>
                  onChange({
                    ...metrics,
                    weightKg: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded-xl border border-[#e6e4de] bg-[#fafaf8] px-3 py-2 font-mono text-sm text-[#141413] outline-none transition focus:border-[#141413]"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[11px] font-medium text-[#686762]">
              Training Focus
            </span>
            <select
              value={metrics.goal}
              onChange={(e) =>
                onChange({
                  ...metrics,
                  goal: e.target.value as BodyMetrics["goal"],
                })
              }
              className="mt-1 w-full rounded-xl border border-[#e6e4de] bg-[#fafaf8] px-3 py-2 text-sm text-[#141413] outline-none transition focus:border-[#141413]"
            >
              {GOALS.map((goal) => (
                <option key={goal} value={goal}>
                  {goal}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0efe9] pt-3 text-xs text-[#686762]">
          <span className="font-mono tabular-nums text-[#141413]">
            {metrics.heightCm} cm · {metrics.weightKg} kg
          </span>
          <span className="rounded-full bg-[#f5f4f0] px-2.5 py-0.5 text-[11px] text-[#454440]">
            {metrics.goal}
          </span>
        </div>
      )}

      <p className="mt-2.5 text-[11px] leading-relaxed text-[#7b7a74]">
        {bmi.note}
      </p>
    </section>
  );
}
