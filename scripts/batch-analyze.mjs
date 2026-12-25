import fs from "node:fs/promises";
import path from "node:path";

const INPUT_DIR = path.resolve(process.cwd(), "calibration-videos");
const API_URL = process.env.FORMCHECK_API_URL || "http://localhost:3000/api/analyze";
const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".avi", ".mpg", ".mpeg", ".3gp"]);

async function collectVideos(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectVideos(fullPath)));
    } else if (VIDEO_EXTS.has(path.extname(entry.name).toLowerCase())) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

function mimeFromExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mov") return "video/mov";
  if (ext === ".webm") return "video/webm";
  if (ext === ".avi") return "video/avi";
  if (ext === ".3gp") return "video/3gpp";
  return "video/mp4";
}

async function analyzeOne(filePath) {
  const relName = path.relative(INPUT_DIR, filePath);
  const bytes = await fs.readFile(filePath);
  const blob = new Blob([bytes], { type: mimeFromExt(filePath) });

  const formData = new FormData();
  formData.append("video", blob, path.basename(filePath));
  formData.append("exerciseId", "auto");

  const start = Date.now();
  const res = await fetch(API_URL, { method: "POST", body: formData });
  const elapsedSec = ((Date.now() - start) / 1000).toFixed(1);

  const payload = await res.json();
  if (!res.ok) {
    return { file: relName, ok: false, error: payload?.error || `HTTP ${res.status}`, elapsedSec };
  }
  return { file: relName, ok: true, elapsedSec, result: payload };
}

async function main() {
  try {
    await fs.access(INPUT_DIR);
  } catch {
    console.error(`Directory not found: ${INPUT_DIR}`);
    process.exit(1);
  }

  const videos = await collectVideos(INPUT_DIR);
  if (videos.length === 0) {
    console.error(`No video files found inside ${INPUT_DIR}`);
    process.exit(1);
  }

  console.log(`Found ${videos.length} video(s). Sending to ${API_URL} with Auto-Detect...\n`);

  const reports = [];
  for (let i = 0; i < videos.length; i += 1) {
    const filePath = videos[i];
    const relName = path.relative(INPUT_DIR, filePath);
    console.log(`[${i + 1}/${videos.length}] Analyzing ${relName}...`);
    const outcome = await analyzeOne(filePath);
    reports.push(outcome);

    if (outcome.ok) {
      const r = outcome.result;
      console.log(
        `   -> ${r.exerciseName} | Score: ${r.overallScore}/100 | Elbows: ${r.jointCheck?.elbows?.status} | Knees: ${r.jointCheck?.knees?.status} | Back: ${r.jointCheck?.back?.status} (${outcome.elapsedSec}s)`,
      );
    } else {
      console.log(`   -> ERROR: ${outcome.error} (${outcome.elapsedSec}s)`);
    }
  }

  await fs.writeFile(
    path.join(INPUT_DIR, "report.json"),
    JSON.stringify(reports, null, 2),
    "utf8",
  );

  const mdLines = [
    "# FormCheck Calibration Report",
    "",
    "| File | Detected Exercise | Score | Elbows | Knees | Back | Top Correction |",
    "| :--- | :--- | :---: | :---: | :---: | :---: | :--- |",
    ...reports.map((item) => {
      if (!item.ok) {
        return `| ${item.file} | ERROR | - | - | - | - | ${item.error} |`;
      }
      const r = item.result;
      const topFix = r.corrections?.[0]?.title ?? "None";
      return `| ${item.file} | ${r.exerciseName} | ${r.overallScore}/100 | ${r.jointCheck?.elbows?.status ?? "-"} | ${r.jointCheck?.knees?.status ?? "-"} | ${r.jointCheck?.back?.status ?? "-"} | ${topFix} |`;
    }),
  ];

  await fs.writeFile(
    path.join(INPUT_DIR, "report.md"),
    mdLines.join("\n"),
    "utf8",
  );

  console.log(`\nSaved full results to calibration-videos/report.json and calibration-videos/report.md`);
}

main();
