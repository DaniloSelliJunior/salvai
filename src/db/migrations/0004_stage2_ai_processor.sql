-- Hand-edited (AGENTS.md, section 4): drizzle-kit selected an "error_kind"
-- the old table does not have and relied on PRAGMA foreign_keys=OFF, which
-- does nothing inside the migrator's transaction (and is not needed here:
-- no table points at ai_jobs). Final schema = 0004 snapshot.
CREATE TABLE `processor_locks` (
	`name` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`acquired_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	CONSTRAINT "processor_locks_expires_after_acquired" CHECK("processor_locks"."expires_at" > "processor_locks"."acquired_at")
);
--> statement-breakpoint
CREATE TABLE `__new_ai_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`material_id` text NOT NULL,
	`flow` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`invalid_responses` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer,
	`draft` text,
	`error_kind` text,
	`error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`material_id`) REFERENCES `materials`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ai_jobs_flow_known" CHECK("__new_ai_jobs"."flow" IN ('schedule', 'syllabus')),
	CONSTRAINT "ai_jobs_status_known" CHECK("__new_ai_jobs"."status" IN ('pending', 'running', 'awaiting_review', 'failed', 'completed', 'discarded')),
	CONSTRAINT "ai_jobs_counters" CHECK("__new_ai_jobs"."attempts" >= 0 AND "__new_ai_jobs"."invalid_responses" >= 0),
	CONSTRAINT "ai_jobs_draft_json" CHECK("__new_ai_jobs"."draft" IS NULL OR json_valid("__new_ai_jobs"."draft")),
	CONSTRAINT "ai_jobs_review_has_draft" CHECK("__new_ai_jobs"."status" <> 'awaiting_review' OR "__new_ai_jobs"."draft" IS NOT NULL),
	CONSTRAINT "ai_jobs_error_kind_known" CHECK("__new_ai_jobs"."error_kind" IS NULL OR "__new_ai_jobs"."error_kind" IN ('rate_limit', 'network', 'server', 'permanent', 'invalid_response')),
	CONSTRAINT "ai_jobs_error_short" CHECK(("__new_ai_jobs"."error_kind" IS NULL) = ("__new_ai_jobs"."error" IS NULL) AND ("__new_ai_jobs"."error" IS NULL OR length("__new_ai_jobs"."error") <= 300))
);
--> statement-breakpoint
-- The kind of an old error was never stored. Before this migration no code
-- wrote errors, so this only guards hand-made rows: an error becomes
-- 'permanent' (the job goes to manual entry, nothing is retried by surprise)
-- and its message is cut to the new limit.
INSERT INTO `__new_ai_jobs`("id", "material_id", "flow", "status", "attempts", "invalid_responses", "next_attempt_at", "draft", "error_kind", "error", "created_at", "updated_at") SELECT "id", "material_id", "flow", "status", "attempts", "invalid_responses", "next_attempt_at", "draft", CASE WHEN "error" IS NULL THEN NULL ELSE 'permanent' END, substr("error", 1, 300), "created_at", "updated_at" FROM `ai_jobs`;--> statement-breakpoint
DROP TABLE `ai_jobs`;--> statement-breakpoint
ALTER TABLE `__new_ai_jobs` RENAME TO `ai_jobs`;--> statement-breakpoint
CREATE INDEX `ai_jobs_status_next_attempt_idx` ON `ai_jobs` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `ai_jobs_one_open_per_material` ON `ai_jobs` (`material_id`) WHERE "ai_jobs"."status" IN ('pending', 'running', 'awaiting_review');