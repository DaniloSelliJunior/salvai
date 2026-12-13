-- Hand-edited (AGENTS.md, section 4). drizzle-kit generated a rebuild that
-- (1) selected a term_id the old tables do not have and (2) relied on
-- PRAGMA foreign_keys=OFF, which does nothing inside the migrator's
-- transaction. The final schema is the one in 0002 snapshot.
--
-- assessments: rebuilt with term_id taken from the course.
CREATE TABLE `__new_assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`term_id` text NOT NULL,
	`course_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`weight` real,
	`event_id` text,
	`source_material_id` text,
	`source_page` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`course_id`,`term_id`) REFERENCES `courses`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_material_id`,`term_id`) REFERENCES `materials`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`event_id`,`course_id`) REFERENCES `events`(`id`,`course_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "assessments_weight_range" CHECK("__new_assessments"."weight" IS NULL OR ("__new_assessments"."weight" > 0 AND "__new_assessments"."weight" <= 1)),
	CONSTRAINT "assessments_source_page" CHECK("__new_assessments"."source_page" IS NULL OR ("__new_assessments"."source_page" >= 1 AND "__new_assessments"."source_material_id" IS NOT NULL))
);--> statement-breakpoint
INSERT INTO `__new_assessments`("id", "term_id", "course_id", "name", "name_key", "weight", "event_id", "source_material_id", "source_page", "created_at") SELECT a."id", c."term_id", a."course_id", a."name", a."name_key", a."weight", a."event_id", a."source_material_id", a."source_page", a."created_at" FROM `assessments` a JOIN `courses` c ON c."id" = a."course_id";--> statement-breakpoint
DROP TABLE `assessments`;--> statement-breakpoint
ALTER TABLE `__new_assessments` RENAME TO `assessments`;--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_course_id_name_key_unique` ON `assessments` (`course_id`,`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_event_id_unique` ON `assessments` (`event_id`);--> statement-breakpoint
-- schedule_slots: lessons point to it with ON DELETE RESTRICT, so it cannot be
-- dropped while lessons exist. The lessons are copied aside, dropped and
-- recreated with the same ids after the rebuild.
CREATE TABLE `__lessons_copy` AS SELECT "id", "course_id", "slot_id", "date", "created_at" FROM `lessons`;--> statement-breakpoint
DROP TABLE `lessons`;--> statement-breakpoint
CREATE TABLE `__new_schedule_slots` (
	`id` text PRIMARY KEY NOT NULL,
	`term_id` text NOT NULL,
	`course_id` text NOT NULL,
	`weekday` integer NOT NULL,
	`start_time` text NOT NULL,
	`end_time` text NOT NULL,
	`location` text,
	`valid_from` text,
	`valid_until` text,
	`source_material_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`course_id`,`term_id`) REFERENCES `courses`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_material_id`,`term_id`) REFERENCES `materials`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "schedule_slots_weekday_iso" CHECK("__new_schedule_slots"."weekday" BETWEEN 1 AND 7),
	CONSTRAINT "schedule_slots_times_format" CHECK(("__new_schedule_slots"."start_time" GLOB '[0-1][0-9]:[0-5][0-9]' OR "__new_schedule_slots"."start_time" GLOB '2[0-3]:[0-5][0-9]') AND ("__new_schedule_slots"."end_time" GLOB '[0-1][0-9]:[0-5][0-9]' OR "__new_schedule_slots"."end_time" GLOB '2[0-3]:[0-5][0-9]')),
	CONSTRAINT "schedule_slots_end_after_start" CHECK("__new_schedule_slots"."end_time" > "__new_schedule_slots"."start_time"),
	CONSTRAINT "schedule_slots_valid_dates_format" CHECK(("__new_schedule_slots"."valid_from" IS NULL OR "__new_schedule_slots"."valid_from" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]') AND ("__new_schedule_slots"."valid_until" IS NULL OR "__new_schedule_slots"."valid_until" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')),
	CONSTRAINT "schedule_slots_valid_until_after_from" CHECK("__new_schedule_slots"."valid_from" IS NULL OR "__new_schedule_slots"."valid_until" IS NULL OR "__new_schedule_slots"."valid_until" >= "__new_schedule_slots"."valid_from")
);--> statement-breakpoint
INSERT INTO `__new_schedule_slots`("id", "term_id", "course_id", "weekday", "start_time", "end_time", "location", "valid_from", "valid_until", "source_material_id", "created_at") SELECT s."id", c."term_id", s."course_id", s."weekday", s."start_time", s."end_time", s."location", s."valid_from", s."valid_until", s."source_material_id", s."created_at" FROM `schedule_slots` s JOIN `courses` c ON c."id" = s."course_id";--> statement-breakpoint
DROP TABLE `schedule_slots`;--> statement-breakpoint
ALTER TABLE `__new_schedule_slots` RENAME TO `schedule_slots`;--> statement-breakpoint
CREATE INDEX `schedule_slots_course_id_idx` ON `schedule_slots` (`course_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `schedule_slots_id_course_id_unique` ON `schedule_slots` (`id`,`course_id`);--> statement-breakpoint
CREATE TABLE `lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`slot_id` text NOT NULL,
	`date` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`slot_id`,`course_id`) REFERENCES `schedule_slots`(`id`,`course_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "lessons_date_format" CHECK("lessons"."date" GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]')
);--> statement-breakpoint
INSERT INTO `lessons`("id", "course_id", "slot_id", "date", "created_at") SELECT "id", "course_id", "slot_id", "date", "created_at" FROM `__lessons_copy`;--> statement-breakpoint
DROP TABLE `__lessons_copy`;--> statement-breakpoint
CREATE UNIQUE INDEX `lessons_slot_id_date_unique` ON `lessons` (`slot_id`,`date`);--> statement-breakpoint
CREATE INDEX `lessons_course_id_date_idx` ON `lessons` (`course_id`,`date`);
