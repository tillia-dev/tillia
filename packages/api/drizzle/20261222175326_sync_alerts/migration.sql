ALTER TABLE `integrations` ADD `last_sync_attempt_at` integer;--> statement-breakpoint
ALTER TABLE `integrations` ADD `last_sync_success_at` integer;--> statement-breakpoint
ALTER TABLE `integrations` ADD `sync_failing_since` integer;--> statement-breakpoint
ALTER TABLE `integrations` ADD `sync_alerted_at` integer;--> statement-breakpoint
ALTER TABLE `integrations` ADD `sync_error` text;--> statement-breakpoint
ALTER TABLE `users` ADD `ntfy_topic` text;