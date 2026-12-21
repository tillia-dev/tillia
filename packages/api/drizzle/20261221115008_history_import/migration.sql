ALTER TABLE `jobs` ADD `cursor` text;--> statement-breakpoint
ALTER TABLE `jobs` ADD `empty_months` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `jobs` ADD `imported` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_jobs` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`start_date` text,
	`cursor` text,
	`empty_months` integer DEFAULT 0 NOT NULL,
	`imported` integer DEFAULT 0 NOT NULL,
	`error` text,
	`user_id` text NOT NULL,
	`integration_id` text NOT NULL,
	`created_at` integer,
	`finished_at` integer
);
--> statement-breakpoint
INSERT INTO `__new_jobs`(`id`, `kind`, `status`, `start_date`, `error`, `user_id`, `integration_id`, `created_at`, `finished_at`) SELECT `id`, `kind`, `status`, `start_date`, `error`, `user_id`, `integration_id`, `created_at`, `finished_at` FROM `jobs`;--> statement-breakpoint
DROP TABLE `jobs`;--> statement-breakpoint
ALTER TABLE `__new_jobs` RENAME TO `jobs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_jobs_status` ON `jobs` (`status`,`created_at`);