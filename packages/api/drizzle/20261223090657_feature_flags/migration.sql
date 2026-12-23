CREATE TABLE `feature_flags` (
	`user_id` text NOT NULL,
	`flag` text NOT NULL,
	`enabled` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `feature_flags_pk` PRIMARY KEY(`user_id`, `flag`)
);
