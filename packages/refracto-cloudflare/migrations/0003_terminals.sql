CREATE TABLE `terminal_sign_ins` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`computer` text NOT NULL,
	`system` text,
	`state` text DEFAULT 'waiting' NOT NULL,
	`user_id` text,
	`ends_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `terminal_sign_ins_code` ON `terminal_sign_ins` (`code`);--> statement-breakpoint
CREATE TABLE `terminals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`ends_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `terminals_user` ON `terminals` (`user_id`);--> statement-breakpoint
CREATE INDEX `terminals_end` ON `terminals` (`ends_at`);--> statement-breakpoint
CREATE TABLE `tries` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`ends_at` integer NOT NULL
);
