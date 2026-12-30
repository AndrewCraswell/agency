CREATE TABLE `component_changes` (
	`project_id` text NOT NULL,
	`run_id` text NOT NULL,
	`component_id` text NOT NULL,
	`waiting` text,
	`approved_at` text,
	`shot` text,
	PRIMARY KEY(`project_id`, `run_id`, `component_id`),
	FOREIGN KEY (`project_id`,`run_id`) REFERENCES `runs`(`project_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `component_changes_approved` ON `component_changes` (`project_id`,`component_id`,`run_id`,`approved_at`) WHERE "component_changes"."approved_at" is not null;