CREATE TABLE `better_apps_event` (
	`id` text PRIMARY KEY NOT NULL,
	`feature` text NOT NULL,
	`type` text NOT NULL,
	`data` text,
	`actor` text,
	`author` text,
	`silent` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`available_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text
);
--> statement-breakpoint
CREATE INDEX `better_apps_event_available` ON `better_apps_event` (`available_at`);--> statement-breakpoint
CREATE TABLE `comment` (
	`id` text PRIMARY KEY NOT NULL,
	`thread_id` text NOT NULL,
	`org_id` text DEFAULT '' NOT NULL,
	`author_type` text NOT NULL,
	`author_id` text NOT NULL,
	`author_name` text,
	`format` text DEFAULT 'text' NOT NULL,
	`body` text,
	`body_text` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`edited_at` integer,
	`deleted_at` integer,
	`metadata` text,
	`hidden_at` integer,
	FOREIGN KEY (`thread_id`) REFERENCES `comment_thread`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `comment_by_thread` ON `comment` (`thread_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `comment_by_author` ON `comment` (`author_type`,`author_id`);--> statement-breakpoint
CREATE INDEX `comment_by_hiding` ON `comment` (`hidden_at`);--> statement-breakpoint
CREATE TABLE `comment_thread` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text DEFAULT '' NOT NULL,
	`subject_type` text NOT NULL,
	`subject_id` text NOT NULL,
	`visibility` text DEFAULT 'default' NOT NULL,
	`anchor_kind` text,
	`anchor` text,
	`anchor_version` text,
	`status` text DEFAULT 'open' NOT NULL,
	`resolved_at` integer,
	`resolved_by` text,
	`resolved_by_type` text,
	`created_by` text NOT NULL,
	`created_by_type` text DEFAULT 'user' NOT NULL,
	`created_at` integer NOT NULL,
	`last_activity_at` integer NOT NULL,
	`comment_count` integer DEFAULT 0 NOT NULL,
	`metadata` text
);
--> statement-breakpoint
CREATE INDEX `comment_thread_by_activity` ON `comment_thread` (`subject_type`,`subject_id`,`org_id`,`last_activity_at`);--> statement-breakpoint
CREATE INDEX `comment_thread_by_creation` ON `comment_thread` (`subject_type`,`subject_id`,`org_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `comment_thread_of_note` ON `comment_thread` (`subject_id`,"metadata" ->> '$.runId',"metadata" ->> '$.note.id',"metadata" ->> '$.note.createdAt');--> statement-breakpoint
CREATE TABLE `conversation_reads` (
	`thread_id` text NOT NULL,
	`user_id` text NOT NULL,
	`read_at` integer NOT NULL,
	`is_unread` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`thread_id`, `user_id`),
	FOREIGN KEY (`thread_id`) REFERENCES `comment_thread`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `reaction` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text DEFAULT '' NOT NULL,
	`subject_type` text NOT NULL,
	`subject_id` text NOT NULL,
	`user_id` text NOT NULL,
	`emoji` text NOT NULL,
	`slot` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reaction_by_user` ON `reaction` (`subject_type`,`subject_id`,`org_id`,`user_id`,`emoji`);--> statement-breakpoint
CREATE UNIQUE INDEX `reaction_slot` ON `reaction` (`subject_type`,`subject_id`,`org_id`,`user_id`,`slot`);--> statement-breakpoint
CREATE INDEX `reaction_by_emoji` ON `reaction` (`subject_type`,`subject_id`,`org_id`,`emoji`,`created_at`);--> statement-breakpoint
CREATE INDEX `reaction_of_user` ON `reaction` (`user_id`);--> statement-breakpoint
CREATE TABLE `reaction_move` (
	`id` text PRIMARY KEY NOT NULL,
	`to_org_id` text DEFAULT '' NOT NULL,
	`deleted` integer DEFAULT false NOT NULL,
	`claim` text NOT NULL,
	`held_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reaction_move_by_time` ON `reaction_move` (`held_at`);--> statement-breakpoint
CREATE TABLE `reaction_removal` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reaction_removal_by_time` ON `reaction_removal` (`created_at`);