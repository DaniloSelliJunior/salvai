CREATE TABLE `ai_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`material_id` text NOT NULL,
	`flow` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`invalid_responses` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer,
	`draft` text,
	`error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ai_jobs_flow_known" CHECK("ai_jobs"."flow" IN ('schedule', 'syllabus')),
	CONSTRAINT "ai_jobs_status_known" CHECK("ai_jobs"."status" IN ('pending', 'running', 'awaiting_review', 'failed', 'completed', 'discarded')),
	CONSTRAINT "ai_jobs_counters" CHECK("ai_jobs"."attempts" >= 0 AND "ai_jobs"."invalid_responses" >= 0),
	CONSTRAINT "ai_jobs_draft_json" CHECK("ai_jobs"."draft" IS NULL OR json_valid("ai_jobs"."draft")),
	CONSTRAINT "ai_jobs_review_has_draft" CHECK("ai_jobs"."status" <> 'awaiting_review' OR "ai_jobs"."draft" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX `ai_jobs_status_next_attempt_idx` ON `ai_jobs` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `ai_jobs_one_open_per_material` ON `ai_jobs` (`material_id`) WHERE "ai_jobs"."status" IN ('pending', 'running', 'awaiting_review');--> statement-breakpoint
CREATE TABLE `assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`weight` real,
	`event_id` text,
	`source_material_id` text,
	`source_page` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`event_id`,`course_id`) REFERENCES `events`(`id`,`course_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "assessments_weight_range" CHECK("assessments"."weight" IS NULL OR ("assessments"."weight" > 0 AND "assessments"."weight" <= 1)),
	CONSTRAINT "assessments_source_page" CHECK("assessments"."source_page" IS NULL OR ("assessments"."source_page" >= 1 AND "assessments"."source_material_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_course_id_name_key_unique` ON `assessments` (`course_id`,`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_event_id_unique` ON `assessments` (`event_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`term_id` text NOT NULL,
	`course_id` text,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`date` text NOT NULL,
	`source_material_id` text,
	`source_page` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`course_id`,`term_id`) REFERENCES `courses`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_material_id`,`term_id`) REFERENCES `materials`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "events_kind_known" CHECK("events"."kind" IN ('exam', 'assignment', 'holiday', 'other')),
	CONSTRAINT "events_date_format" CHECK("events"."date" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
	CONSTRAINT "events_course_by_kind" CHECK(("events"."kind" = 'holiday' AND "events"."course_id" IS NULL) OR ("events"."kind" IN ('exam', 'assignment') AND "events"."course_id" IS NOT NULL) OR "events"."kind" = 'other'),
	CONSTRAINT "events_source_page" CHECK("events"."source_page" IS NULL OR ("events"."source_page" >= 1 AND "events"."source_material_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_id_course_id_unique` ON `events` (`id`,`course_id`);--> statement-breakpoint
CREATE INDEX `events_term_id_date_idx` ON `events` (`term_id`,`date`);--> statement-breakpoint
CREATE TABLE `lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`slot_id` text NOT NULL,
	`date` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`slot_id`,`course_id`) REFERENCES `schedule_slots`(`id`,`course_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "lessons_date_format" CHECK("lessons"."date" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lessons_slot_id_date_unique` ON `lessons` (`slot_id`,`date`);--> statement-breakpoint
CREATE INDEX `lessons_course_id_date_idx` ON `lessons` (`course_id`,`date`);--> statement-breakpoint
CREATE TABLE `schedule_slots` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`weekday` integer NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text NOT NULL,
	`location` text,
	`valid_from` text,
	`valid_until` text,
	`source_material_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "schedule_slots_weekday_iso" CHECK("schedule_slots"."weekday" BETWEEN 1 AND 7),
	CONSTRAINT "schedule_slots_times_format" CHECK(("schedule_slots"."start_time" GLOB '[0-1][0-9]:[0-5][0-9]' OR "schedule_slots"."start_time" GLOB '2[0-3]:[0-5][0-9]') AND ("schedule_slots"."end_time" GLOB '[0-1][0-9]:[0-5][0-9]' OR "schedule_slots"."end_time" GLOB '2[0-3]:[0-5][0-9]')),
	CONSTRAINT "schedule_slots_end_after_start" CHECK("schedule_slots"."end_time" > "schedule_slots"."start_time"),
	CONSTRAINT "schedule_slots_valid_dates_format" CHECK(("schedule_slots"."valid_from" IS NULL OR "schedule_slots"."valid_from" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]') AND ("schedule_slots"."valid_until" IS NULL OR "schedule_slots"."valid_until" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')),
	CONSTRAINT "schedule_slots_valid_until_after_from" CHECK("schedule_slots"."valid_from" IS NULL OR "schedule_slots"."valid_until" IS NULL OR "schedule_slots"."valid_until" >= "schedule_slots"."valid_from")
);
--> statement-breakpoint
CREATE INDEX `schedule_slots_course_id_idx` ON `schedule_slots` (`course_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `schedule_slots_id_course_id_unique` ON `schedule_slots` (`id`,`course_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `materials_id_term_id_unique` ON `materials` (`id`,`term_id`);--> statement-breakpoint
ALTER TABLE `materials` DROP COLUMN `review_status`;