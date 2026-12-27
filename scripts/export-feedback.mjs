/**
 * Exports all 'bad' feedback notes from Supabase `analysis_feedback` so you can
 * review recurring AI mistakes in one place and permanently refine src/lib/exercises.ts.
 *
 * Usage:
 *   node --env-file=.env.local scripts/export-feedback.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function normalizeUrl(raw = "") {
  return raw.trim().replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
}

async function main() {
  const url = normalizeUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("analysis_feedback")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("Could not query analysis_feedback:", error.message);
    process.exit(1);
  }

  const rows = data ?? [];
  const badRows = rows.filter((r) => r.rating === "bad");
  const goodCount = rows.filter((r) => r.rating === "good").length;

  const lines = [
    "# FormCheck Feedback Tuning Summary",
    "",
    `- Total ratings: ${rows.length} (Good: ${goodCount} | Bad: ${badRows.length})`,
    "",
    "## Actionable 'Bad' Ratings",
    "",
    "| Date | Exercise | AI Score | Tags | Note |",
    "| :--- | :--- | :---: | :--- | :--- |",
    ...badRows.map((r) => {
      const date = new Date(r.created_at).toLocaleDateString();
      const tags = Array.isArray(r.reason_tags) ? r.reason_tags.join(", ") : "";
      const note = (r.note || "").replace(/\r?\n/g, " ");
      return `| ${date} | ${r.exercise_name} | ${r.overall_score}/100 | ${tags || "-"} | ${note || "-"} |`;
    }),
  ];

  const outPath = path.resolve(process.cwd(), "calibration-feedback.md");
  await fs.writeFile(outPath, lines.join("\n"), "utf8");
  console.log(lines.join("\n"));
  console.log(`\nSaved to ${outPath}`);
}

main();
