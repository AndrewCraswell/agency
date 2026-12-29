CREATE TABLE `run_reviewers` (
	`project_id` text NOT NULL,
	`place` text NOT NULL,
	`user_id` text NOT NULL,
	`is_optional` integer NOT NULL,
	`asked_by` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`project_id`, `place`, `user_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `run_reviewers_user` ON `run_reviewers` (`user_id`);