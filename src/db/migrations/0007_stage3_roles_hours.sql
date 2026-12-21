-- Hand-edited (AGENTS.md, section 4): drizzle-kit wanted to recreate
-- assessments and lessons. Every change here only adds a column with its CHECK
-- and one index, so no table is recreated and no row is touched (same reason
-- as 0006). Final schema = 0007 snapshot.
ALTER TABLE `assessments` ADD `role` text DEFAULT 'regular' NOT NULL CONSTRAINT "assessments_role_known" CHECK("role" IN ('regular', 'substitute', 'complementary'));--> statement-breakpoint
ALTER TABLE `assessments` ADD `rule_key` text CONSTRAINT "assessments_rule_key_filled" CHECK("rule_key" IS NULL OR length("rule_key") > 0);--> statement-breakpoint
ALTER TABLE `lessons` ADD `hours_override` integer CONSTRAINT "lessons_hours_override_positive" CHECK("hours_override" IS NULL OR "hours_override" > 0);--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_course_id_rule_key_unique` ON `assessments` (`course_id`,`rule_key`) WHERE "assessments"."role" = 'regular';
