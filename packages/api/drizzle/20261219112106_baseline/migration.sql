CREATE TABLE `activities` (
	`id` text PRIMARY KEY,
	`garmin_activity_id` text NOT NULL,
	`name` text,
	`type_key` text NOT NULL,
	`start_time_local` integer NOT NULL,
	`start_time_gmt` integer NOT NULL,
	`distance_m` real,
	`duration_s` real,
	`metrics` text,
	`user_id` text NOT NULL,
	`integration_id` text NOT NULL,
	`created_at` integer,
	CONSTRAINT `activities_user_id_garmin_activity_id_unique` UNIQUE(`user_id`,`garmin_activity_id`)
);
--> statement-breakpoint
CREATE TABLE `activity_details` (
	`activity_id` text PRIMARY KEY,
	`version` integer DEFAULT 1 NOT NULL,
	`point_count` integer,
	`route` text,
	`series` text,
	`splits` text,
	`weather` text,
	`hr_zones` text,
	`power_zones` text,
	`exercise_sets` text,
	`fetched_at` integer
);
--> statement-breakpoint
CREATE TABLE `cycle_days` (
	`id` text PRIMARY KEY,
	`date` text NOT NULL,
	`temperature_c` real,
	`flow` text,
	`mucus` text,
	`lh_test` text,
	`notes` text,
	`user_id` text NOT NULL,
	`updated_at` integer,
	CONSTRAINT `cycle_days_user_id_date_unique` UNIQUE(`user_id`,`date`)
);
--> statement-breakpoint
CREATE TABLE `documents` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`kind` text,
	`title` text,
	`document_date` text,
	`notes` text,
	`lab_name` text,
	`filename` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`sha256` text NOT NULL,
	`file_path` text NOT NULL,
	`status` text NOT NULL,
	`error` text,
	`ocr_text` text,
	`model` text,
	`read_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `documents_user_id_sha256_unique` UNIQUE(`user_id`,`sha256`)
);
--> statement-breakpoint
CREATE TABLE `integrations` (
	`id` text PRIMARY KEY,
	`vendor` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`external_user_id` text,
	`scope` text,
	`expires_at` integer,
	`garmin_email` text,
	`garmin_password` text,
	`user_id` text NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `invites` (
	`id` text PRIMARY KEY,
	`email` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer
);
--> statement-breakpoint
CREATE TABLE `lab_results` (
	`id` text PRIMARY KEY,
	`document_id` text NOT NULL,
	`user_id` text NOT NULL,
	`marker_key` text,
	`suggested_marker` text,
	`marker_name` text,
	`label` text NOT NULL,
	`value` real NOT NULL,
	`unit` text,
	`ref_low` real,
	`ref_high` real,
	`flag` text,
	`collected_at` text,
	`confidence` real NOT NULL,
	`status` text NOT NULL,
	`reviewed_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_clients` (
	`id` text PRIMARY KEY,
	`secret_hash` text,
	`redirect_uris` text NOT NULL,
	`metadata` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_codes` (
	`id` text PRIMARY KEY,
	`client_id` text NOT NULL,
	`user_id` text NOT NULL,
	`redirect_uri` text NOT NULL,
	`code_challenge` text NOT NULL,
	`scope` text NOT NULL,
	`resource` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_tokens` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`client_id` text NOT NULL,
	`user_id` text NOT NULL,
	`scope` text NOT NULL,
	`resource` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `observations` (
	`id` text PRIMARY KEY,
	`source` text NOT NULL,
	`type` text NOT NULL,
	`label` text NOT NULL,
	`unit` text,
	`value` real NOT NULL,
	`observed_at` integer NOT NULL,
	`user_id` text NOT NULL,
	`integration_id` text NOT NULL,
	`created_at` integer,
	CONSTRAINT `observations_user_id_observed_at_type_source_unique` UNIQUE(`user_id`,`observed_at`,`type`,`source`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sleep_nights` (
	`id` text PRIMARY KEY,
	`date` text NOT NULL,
	`start_gmt` integer NOT NULL,
	`end_gmt` integer NOT NULL,
	`local_offset_ms` integer NOT NULL,
	`score` integer,
	`quality` text,
	`stages` text NOT NULL,
	`heart_rate` text,
	`user_id` text NOT NULL,
	`integration_id` text NOT NULL,
	`fetched_at` integer,
	CONSTRAINT `sleep_nights_user_id_date_unique` UNIQUE(`user_id`,`date`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`api_key` text NOT NULL,
	`sex` text,
	`birth_date` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_activities_user_start` ON `activities` (`user_id`,`start_time_gmt`);--> statement-breakpoint
CREATE INDEX `idx_activities_user_type_start` ON `activities` (`user_id`,`type_key`,`start_time_gmt`);--> statement-breakpoint
CREATE INDEX `idx_documents_user_date` ON `documents` (`user_id`,`document_date`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_lab_results_user_marker_date` ON `lab_results` (`user_id`,`marker_key`,`collected_at`);--> statement-breakpoint
CREATE INDEX `idx_lab_results_document` ON `lab_results` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_oauth_tokens_user` ON `oauth_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_date_source_type` ON `observations` (`user_id`,`observed_at`,`source`,`type`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);