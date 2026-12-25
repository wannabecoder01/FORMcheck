# FormCheck — Minimal AI Exercise Form Coach (Iteration 1)

A clean, minimal web app where you pick a foundational exercise (**Bicep Curl, Squat, Push-Up, Shoulder Press, or Plank**), upload a short workout clip, view a calm processing screen, and get structured technique corrections paired with curated form videos.

---

## Features in Iteration 1
- **Minimal Dashboard**: Clean studio-style upload flow with inline **BMI & Body Metrics** tracker (saved locally in the browser).
- **5 Beginner-Friendly Exercises**: Bicep Curl, Squat, Push-Up, Shoulder Press, and Plank — each with its own AI coaching checklist.
- **Upload → Processing → Results Flow**: Instant video preview, step-by-step analysis screen, SVG form score ring, timestamp jump chips, and prioritized fix drills.
- **Dual Reference Video Player**:
  - **YouTube Tutorials**: Curated, verified embeddable tutorials + direct search links for YouTube Shorts & Instagram Reels.
  - **Private Coach Video**: Drop your own `.mp4` clip into `public/reference-videos/` and FormCheck plays it automatically (or preview any local video right inside the browser).
- **Preview Mode Included**: Explore the full UX immediately before plugging in an API key.
- **Real AI Ready**: Server-side `/api/analyze` route powered by the official `@google/genai` SDK (Gemini Files API + Interactions API structured JSON output).

---

## Quick Start (Local Setup)

1. **Install dependencies** (already done if generated locally):
   ```bash
   npm install
   ```

2. **Add your free Gemini API key** (optional for Preview Mode, required for real video analysis):
   - Visit [Google AI Studio](https://aistudio.google.com/apikey) and create a free API key.
   - Copy `.env.example` to `.env.local`:
     ```bash
     cp .env.example .env.local
     ```
   - Paste your key:
     ```env
     GEMINI_API_KEY=your_real_key_here
     GEMINI_MODEL=gemini-3.8-flash
     ```

3. **Run the app**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Customizing Your App

- **Edit exercises, AI coaching guidelines, or YouTube video IDs:**
  `src/lib/exercises.ts`
- **Add your own private corrected-form videos:**
  Place `.mp4` files inside `public/reference-videos/` named `bicep-curl.mp4`, `squat.mp4`, `push-up.mp4`, `shoulder-press.mp4`, or `plank.mp4`.
- **Inspect the AI video analysis backend:**
  `src/app/api/analyze/route.ts`

---

## Roadmap Ideas (Next Iterations)
- Iteration 2: Add **Supabase / Firebase** auth + database to persist workout clips and BMI progress over time.
- Iteration 3: Add **MediaPipe Pose** in the browser to draw skeleton joint overlays directly on the video.
- Iteration 4: Expand into **Boxing** (jab/cross guard check) and **Football** (kick/shoot plant-foot check).
- Iteration 5: Deploy live to **Vercel** and record a 60-second demo GIF for your portfolio!
