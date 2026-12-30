CREATE TABLE `runs` (
	`project_id` text NOT NULL,
	`id` text NOT NULL,
	`version` text NOT NULL,
	`commit` text NOT NULL,
	`author` text NOT NULL,
	`author_email` text NOT NULL,
	`is_listed` integer NOT NULL,
	`brief` text NOT NULL,
	`missing_pictures` text NOT NULL,
	PRIMARY KEY(`project_id`, `id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
