// The [!] marks of the review screen. Always set by the code from what the
// AI returned, never by the AI itself: its own confidence is not reliable
// (AGENTS.md, section 7.3).

export type DraftFlagCode =
  // schedule
  | "missing_field"
  | "invalid_time"
  | "conflict"
  // syllabus
  | "date_missing"
  | "date_unrecognized"
  | "date_outside_term"
  | "weight_missing"
  | "weight_unrecognized"
  | "weight_invalid"
  | "kind_missing"
  | "duplicate_name"
  | "name_taken" // review: the course already has an assessment with this name
  | "weights_sum"
  | "course_mismatch"
  | "course_unmatched"
  | "text_truncated"
  | "workload_unrecognized";

export type DraftFlag = { code: DraftFlagCode; message: string };

// Saved inside ai_jobs.draft. A draft written by an older version of the code
// can be recognized (and read again) when the format changes.
export const DRAFT_SCHEMA_VERSION = 1;

export const brDate = (iso: string) => iso.split("-").reverse().join("/");

// 0.3 -> "30", 0.125 -> "12,5".
export const percentText = (fraction: number) =>
  String(Math.round(fraction * 100 * 100) / 100).replace(".", ",");
