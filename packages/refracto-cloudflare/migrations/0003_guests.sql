ALTER TABLE `guests` ADD `user_id` text;--> statement-breakpoint
ALTER TABLE `invitations` ADD `project_id` text REFERENCES projects(id) ON DELETE cascade;