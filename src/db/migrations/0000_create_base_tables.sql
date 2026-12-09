CREATE TABLE `courses` (
	`id` text PRIMARY KEY NOT NULL,
	`term_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`professor` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `courses_term_id_name_key_unique` ON `courses` (`term_id`,`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `courses_id_term_id_unique` ON `courses` (`id`,`term_id`);--> statement-breakpoint
CREATE TABLE `materials` (
	`id` text PRIMARY KEY NOT NULL,
	`term_id` text NOT NULL,
	`course_id` text,
	`original_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`uploaded_at` integer NOT NULL,
	`review_status` text NOT NULL,
	FOREIGN KEY (`term_id`) REFERENCES `terms`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`course_id`,`term_id`) REFERENCES `courses`(`id`,`term_id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `materials_term_id_idx` ON `materials` (`term_id`);--> statement-breakpoint
CREATE INDEX `materials_course_id_idx` ON `materials` (`course_id`);--> statement-breakpoint
CREATE INDEX `materials_sha256_idx` ON `materials` (`sha256`);--> statement-breakpoint
CREATE TABLE `terms` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "terms_end_after_start" CHECK("terms"."end_date" > "terms"."start_date")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `terms_user_id_name_key_unique` ON `terms` (`user_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text,
	`created_at` integer NOT NULL
);
