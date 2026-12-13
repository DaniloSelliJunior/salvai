-- Hand-edited (AGENTS.md, section 4): drizzle-kit selected a "kind" the old
-- table does not have and relied on PRAGMA foreign_keys=OFF, which does
-- nothing inside the migrator's transaction. Final schema = 0003 snapshot.
--
-- The new key (event_id, course_id, kind) needs its unique target first.
CREATE UNIQUE INDEX `events_id_course_id_kind_unique` ON `events` (`id`,`course_id`,`kind`);--> statement-breakpoint
CREATE TABLE `__new_assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`term_id` text NOT NULL,
	`course_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`kind` text NOT NULL,
	`weight` real,
	`event_id` text,
	`source_material_id` text,
	`source_page` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`course_id`,`term_id`) REFERENCES `courses`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`source_material_id`,`term_id`) REFERENCES `materials`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`event_id`,`course_id`,`kind`) REFERENCES `events`(`id`,`course_id`,`kind`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "assessments_kind_known" CHECK("__new_assessments"."kind" IN ('exam', 'assignment')),
	CONSTRAINT "assessments_weight_range" CHECK("__new_assessments"."weight" IS NULL OR ("__new_assessments"."weight" > 0 AND "__new_assessments"."weight" <= 1)),
	CONSTRAINT "assessments_source_page" CHECK("__new_assessments"."source_page" IS NULL OR ("__new_assessments"."source_page" >= 1 AND "__new_assessments"."source_material_id" IS NOT NULL))
);--> statement-breakpoint
-- The kind comes from the linked event. Without a date (no event) it was
-- never stored: those become 'exam', the most common case, and the screen
-- lets the student change it.
INSERT INTO `__new_assessments`("id", "term_id", "course_id", "name", "name_key", "kind", "weight", "event_id", "source_material_id", "source_page", "created_at") SELECT a."id", a."term_id", a."course_id", a."name", a."name_key", COALESCE(e."kind", 'exam'), a."weight", a."event_id", a."source_material_id", a."source_page", a."created_at" FROM `assessments` a LEFT JOIN `events` e ON e."id" = a."event_id";--> statement-breakpoint
DROP TABLE `assessments`;--> statement-breakpoint
ALTER TABLE `__new_assessments` RENAME TO `assessments`;--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_course_id_name_key_unique` ON `assessments` (`course_id`,`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `assessments_event_id_unique` ON `assessments` (`event_id`);--> statement-breakpoint
-- Only now, with the old table gone, the old target can go.
DROP INDEX `events_id_course_id_unique`;
