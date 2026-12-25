export interface BmiSummary {
  value: number;
  category: "Underweight" | "Healthy" | "Overweight" | "Obese";
  toneClass: string;
  markerPercent: number;
  note: string;
}

export function calculateBmi(heightCm: number, weightKg: number): BmiSummary {
  const safeHeight = Math.max(100, Math.min(250, Number.isFinite(heightCm) ? heightCm : 175));
  const safeWeight = Math.max(30, Math.min(250, Number.isFinite(weightKg) ? weightKg : 70));
  const meters = safeHeight / 100;
  const raw = safeWeight / (meters * meters);
  const value = Math.round(raw * 10) / 10;

  // Map BMI 15..38 cleanly onto 0..100% progress track
  const markerPercent = Math.max(3, Math.min(97, ((value - 15) / (38 - 15)) * 100));

  if (value < 18.5) {
    return {
      value,
      category: "Underweight",
      toneClass: "text-sky-700 bg-sky-50 border-sky-200",
      markerPercent,
      note: "Focus on progressive strength, clean form, and adequate protein.",
    };
  }
  if (value < 25) {
    return {
      value,
      category: "Healthy",
      toneClass: "text-emerald-700 bg-emerald-50 border-emerald-200",
      markerPercent,
      note: "Solid baseline — prioritize tempo, joint control, and consistency.",
    };
  }
  if (value < 30) {
    return {
      value,
      category: "Overweight",
      toneClass: "text-amber-700 bg-amber-50 border-amber-200",
      markerPercent,
      note: "Controlled compound reps and conditioning protect your joints.",
    };
  }
  return {
    value,
    category: "Obese",
    toneClass: "text-rose-700 bg-rose-50 border-rose-200",
    markerPercent,
    note: "Start with bodyweight/supported variations and pain-free range.",
  };
}
