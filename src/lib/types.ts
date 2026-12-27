export type ExerciseId =
  | "bicep-curl"
  | "hammer-curl"
  | "bench-press"
  | "incline-bench-press"
  | "chest-fly"
  | "push-up"
  | "dips"
  | "tricep-pushdown"
  | "pull-up"
  | "lat-pulldown"
  | "barbell-row"
  | "seated-cable-row"
  | "face-pull"
  | "shoulder-press"
  | "lateral-raise"
  | "squat"
  | "deadlift"
  | "romanian-deadlift"
  | "lunge"
  | "bulgarian-split-squat"
  | "leg-press"
  | "hanging-leg-raise"
  | "plank";

export type ExerciseSelection = "auto" | ExerciseId;

export type CorrectionSeverity = "high" | "medium" | "low";

export type JointStatus = "good" | "watch" | "not_visible";

export interface JointCheckItem {
  status: JointStatus;
  note: string;
}

export interface JointCheckSummary {
  elbows: JointCheckItem;
  knees: JointCheckItem;
  back: JointCheckItem;
}

export interface ReferenceVideo {
  id: string;
  youtubeId: string;
  title: string;
  channel: string;
  durationLabel: string;
  focusTag: string;
  summary: string;
  /** Keywords that help match a specific AI correction to this video */
  keywords: string[];
}

export interface ExerciseDefinition {
  id: ExerciseId;
  name: string;
  shortName: string;
  category: "Upper Body" | "Lower Body" | "Core";
  difficulty: "Beginner";
  cameraAngleTip: string;
  targetMuscles: string[];
  /** Exact checklist sent to Gemini so the AI grades strictly against your coaching rules */
  guidelines: string[];
  /** Common form errors the model should actively watch for */
  commonMistakes: string[];
  /** Verified embeddable YouTube form tutorials (checked via YouTube oEmbed) */
  referenceVideos: ReferenceVideo[];
  /** Search queries for external short-form links (Shorts / Reels) */
  shortsSearchQuery: string;
  reelsSearchQuery: string;
  /** Filename Gagan can drop into `public/reference-videos/` to override with a private clip */
  privateVideoFilename: string;
}

export interface FormCorrection {
  id: string;
  title: string;
  bodyArea: string;
  severity: CorrectionSeverity;
  timestampSeconds: number | null;
  observation: string;
  howToFix: string;
  drill: string;
  /** Optional ID matching one of the exercise's referenceVideos */
  matchedVideoId?: string;
}

export interface FormAnalysisResult {
  id: string;
  exerciseId: ExerciseId;
  exerciseName: string;
  autoDetected?: boolean;
  detectionConfidence?: "high" | "medium" | "low";
  needsExerciseConfirmation?: boolean;
  reusedCachedResult?: boolean;
  overallScore: number;
  verdict: "Strong Form" | "Solid Foundation" | "Needs Adjustment" | "Reset & Rebuild";
  summary: string;
  cameraQualityNote: string;
  estimatedReps: number | null;
  jointCheck: JointCheckSummary;
  strengths: string[];
  corrections: FormCorrection[];
  nextSessionFocus: string;
  analyzedAt: string;
  mode: "live" | "demo";
  modelUsed?: string;
  videoFileName: string;
}

export interface BodyMetrics {
  heightCm: number;
  weightKg: number;
  goal: "Build Muscle" | "Fat Loss" | "Athletic Form" | "Boxing Conditioning";
}

export interface AppStatusResponse {
  aiConfigured: boolean;
  model: string;
  privateVideos: Partial<Record<ExerciseId, string | null>>;
}
