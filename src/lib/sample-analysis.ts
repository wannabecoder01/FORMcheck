import type { ExerciseId, FormAnalysisResult } from "./types";
import { EXERCISE_MAP } from "./exercises";

/**
 * Sample preview reports used ONLY when the user clicks "Try sample analysis"
 * or previews the UI without live AI. Clearly tagged as `mode: "demo"`.
 */
export function buildDemoAnalysis(
  exerciseId: ExerciseId,
  videoFileName: string,
  autoDetected = false,
): FormAnalysisResult {
  const exercise = EXERCISE_MAP[exerciseId];
  const base = {
    id: `demo-${Date.now()}`,
    exerciseId,
    exerciseName: exercise.name,
    autoDetected,
    analyzedAt: new Date().toISOString(),
    mode: "demo" as const,
    videoFileName,
    cameraQualityNote:
      "Preview report — connect a real clip in AI Ready mode to analyze your elbows, knees, and back live.",
  };

  switch (exerciseId) {
    case "bicep-curl":
      return {
        ...base,
        overallScore: 76,
        verdict: "Solid Foundation",
        summary:
          "Your curling cadence looks controlled, with good wrist alignment. Keeping your elbows tucked beside your ribs and removing the slight lower-back lean will put more tension straight onto your biceps.",
        estimatedReps: 6,
        jointCheck: {
          elbows: { status: "watch", note: "Drift slightly forward at the top of reps 4–6." },
          knees: { status: "good", note: "Soft, steady stance with no knee bounce." },
          back: { status: "watch", note: "Mild torso lean backward on heavier reps." },
        },
        strengths: [
          "Good top squeeze with palms turning upward cleanly.",
          "Knees stay quiet and grounded shoulder-width.",
        ],
        corrections: [
          {
            id: "c1",
            title: "Eliminate lower-back swing on the lift",
            bodyArea: "Back & Core",
            severity: "high",
            timestampSeconds: 3,
            observation:
              "On harder reps, your upper back leans slightly backward to initiate momentum off the bottom.",
            howToFix:
              "Brace your abs and squeeze your glutes before every rep. Lower the weight ~15% if needed so only your forearms move.",
            drill: "Back-against-the-wall curls: keep shoulders and hips gently touching a wall for 2 slow sets of 10.",
            matchedVideoId: "curl-mindpump",
          },
          {
            id: "c2",
            title: "Keep elbows pinned beside your ribs",
            bodyArea: "Elbows",
            severity: "medium",
            timestampSeconds: 6,
            observation:
              "Elbows slide forward slightly past the midline as the dumbbell approaches shoulder height.",
            howToFix:
              "Imagine holding a rolled towel tucked gently under each armpit throughout the curl.",
            drill: "Pause 1 second at 90 degrees on every rep and verify your upper arm stays vertical.",
            matchedVideoId: "curl-howcast",
          },
        ],
        nextSessionFocus: "Pinned elbows + zero torso swing with a 3-second lowering tempo.",
      };

    case "squat":
      return {
        ...base,
        overallScore: 79,
        verdict: "Solid Foundation",
        summary:
          "Great control on the descent and solid depth through the hips. Driving your knees outward over your toes and keeping your upper back braced out of the hole will make every rep stronger.",
        estimatedReps: 5,
        jointCheck: {
          elbows: { status: "good", note: "Arms/elbows stay steady and balanced." },
          knees: { status: "watch", note: "Mild inward cave as you drive out of the bottom." },
          back: { status: "good", note: "Neutral spine held well through most of the rep." },
        },
        strengths: [
          "Consistent controlled descent without dropping into the bottom.",
          "Back angle stays mostly upright through the top half.",
        ],
        corrections: [
          {
            id: "s1",
            title: "Drive knees outward in line with toes",
            bodyArea: "Knees",
            severity: "high",
            timestampSeconds: 4,
            observation:
              "As you start driving upward out of the bottom, your knees pinch slightly inward.",
            howToFix:
              "Grip the floor with your feet and actively push your knees out toward your pinky toes as you stand up.",
            drill: "Mini-band squats: place a light band just above the knees for 2 warm-up sets of 10.",
            matchedVideoId: "squat-nippard",
          },
          {
            id: "s2",
            title: "Brace your back before descending",
            bodyArea: "Back & Core",
            severity: "medium",
            timestampSeconds: 2,
            observation:
              "Chest tips forward slightly at the bottom turn-around.",
            howToFix:
              "Take a calm belly breath into your ribs and stiffen your upper back before unlocking your hips.",
            drill: "2-second pause squats with bodyweight focusing on keeping chest proud.",
            matchedVideoId: "squat-ethier",
          },
        ],
        nextSessionFocus: "Track knees over toes + braced back out of the bottom.",
      };

    default:
      return {
        ...base,
        overallScore: 78,
        verdict: "Solid Foundation",
        summary: `Clean ${exercise.shortName} tempo with solid control. Tuning your elbow path and back stability will sharpen the movement and protect your joints.`,
        estimatedReps: exerciseId === "plank" ? null : 6,
        jointCheck: {
          elbows: { status: "watch", note: "Keep elbow angle consistent through the sticking point." },
          knees: { status: "good", note: "Lower body and knees stay quiet and grounded." },
          back: { status: "good", note: "Neutral back posture maintained with minimal swing." },
        },
        strengths: [
          "Smooth repetition rhythm without rushing.",
          "Good lower-body stability throughout the set.",
        ],
        corrections: [
          {
            id: "d1",
            title: "Lock in consistent elbow path",
            bodyArea: "Elbows",
            severity: "medium",
            timestampSeconds: 4,
            observation:
              "Elbows shift slightly out of their strongest mechanical groove as fatigue sets in.",
            howToFix:
              exercise.guidelines[0] ?? "Keep elbows controlled and aligned with your working muscles.",
            drill: "Perform 2 slow warm-up sets focusing strictly on elbow position before adding load.",
            matchedVideoId: exercise.referenceVideos[0]?.id,
          },
          {
            id: "d2",
            title: "Keep your back braced & steady",
            bodyArea: "Back & Core",
            severity: "low",
            timestampSeconds: 7,
            observation:
              "Slight posture shift appears near the end of the set.",
            howToFix:
              exercise.guidelines[1] ?? "Brace your abs and glutes to keep your spine neutral.",
            drill: "Pause 1 second at peak tension on the first 3 reps of your next set.",
            matchedVideoId: exercise.referenceVideos[0]?.id,
          },
        ],
        nextSessionFocus: "Controlled tempo with steady elbows and a braced back.",
      };
  }
}
