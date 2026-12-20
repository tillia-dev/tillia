CREATE TABLE `jobs` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`start_date` text NOT NULL,
	`error` text,
	`user_id` text NOT NULL,
	`integration_id` text NOT NULL,
	`created_at` integer,
	`finished_at` integer
);
--> statement-breakpoint
ALTER TABLE `users` ADD `onboarded_at` integer;--> statement-breakpoint
CREATE INDEX `idx_jobs_status` ON `jobs` (`status`,`created_at`);--> statement-breakpoint
-- Members who already have data are past first run: only new ones onboard.
UPDATE `users` SET `onboarded_at` = unixepoch() WHERE `id` IN (SELECT `user_id` FROM `integrations` UNION SELECT `user_id` FROM `observations` UNION SELECT `user_id` FROM `documents`);
