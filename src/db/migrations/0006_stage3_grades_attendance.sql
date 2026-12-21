-- Hand-edited (AGENTS.md, section 4): drizzle-kit wanted to recreate courses,
-- assessments and lessons, reading columns the old tables do not have and
-- dropping tables other rows point at (RESTRICT), with a PRAGMA
-- foreign_keys=OFF that does nothing inside the migrator's transaction. Every
-- change here only adds a column, and SQLite adds a column together with its
-- CHECK, so no table is recreated and no row is touched.
-- Final schema = 0006 snapshot.
ALTER TABLE `courses` ADD `workload_hours` integer CONSTRAINT "courses_workload_positive" CHECK("workload_hours" IS NULL OR "workload_hours" > 0);--> statement-breakpoint
ALTER TABLE `courses` ADD `minimum_attendance` real CONSTRAINT "courses_minimum_attendance_range" CHECK("minimum_attendance" IS NULL OR "minimum_attendance" BETWEEN 0 AND 1);--> statement-breakpoint
ALTER TABLE `courses` ADD `grading_rule` text CONSTRAINT "courses_grading_rule_json" CHECK("grading_rule" IS NULL OR json_valid("grading_rule"));--> statement-breakpoint
ALTER TABLE `assessments` ADD `grade` real CONSTRAINT "assessments_grade_range" CHECK("grade" IS NULL OR "grade" >= 0);--> statement-breakpoint
ALTER TABLE `assessments` ADD `max_grade` real CONSTRAINT "assessments_max_grade_positive" CHECK("max_grade" IS NULL OR "max_grade" > 0);--> statement-breakpoint
ALTER TABLE `assessments` ADD `parent_component_id` text CONSTRAINT "assessments_parent_component_filled" CHECK("parent_component_id" IS NULL OR length("parent_component_id") > 0);--> statement-breakpoint
ALTER TABLE `assessments` ADD `missed` integer DEFAULT false NOT NULL CONSTRAINT "assessments_missed_boolean" CHECK("missed" IN (0, 1));--> statement-breakpoint
ALTER TABLE `lessons` ADD `attendance` text CONSTRAINT "lessons_attendance_known" CHECK("attendance" IS NULL OR "attendance" IN ('attended', 'absent', 'partial', 'no_class'));--> statement-breakpoint
ALTER TABLE `lessons` ADD `absence_hours` integer CONSTRAINT "lessons_absence_hours_range" CHECK("absence_hours" IS NULL OR "absence_hours" >= 0);
