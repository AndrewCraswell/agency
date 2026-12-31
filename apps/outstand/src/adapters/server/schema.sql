CREATE TABLE IF NOT EXISTS `account` (
	`id` text PRIMARY KEY,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`userId` text NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`password` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`providerId`,`accountId`)
);

CREATE INDEX IF NOT EXISTS `identity_owner` ON `account` (`userId`);

CREATE TABLE IF NOT EXISTS `accounts` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("accounts"."data"))
);

CREATE INDEX IF NOT EXISTS `accounts_by_workspace` ON `accounts` (`organization_id`,`workspace_id`,`position`);
CREATE TABLE IF NOT EXISTS `activity` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`at` text NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("activity"."data"))
);

CREATE INDEX IF NOT EXISTS `recent_activity` ON `activity` ("organization_id",at DESC);
CREATE TABLE IF NOT EXISTS `alerts` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("alerts"."data"))
);

CREATE INDEX IF NOT EXISTS `alerts_by_workspace` ON `alerts` (`organization_id`,`workspace_id`,`position`);
CREATE TABLE IF NOT EXISTS `api_receipts` (
	`organization_id` text NOT NULL,
	`actor` text NOT NULL,
	`operation` text NOT NULL,
	`request_key` text NOT NULL,
	`intent` text NOT NULL,
	`location` text NOT NULL,
	`workspace_id` text NOT NULL,
	`response` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`organization_id`, `actor`, `operation`, `request_key`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`organization_id`,`location`)
);

CREATE TABLE IF NOT EXISTS `channel_links` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`profile` text NOT NULL,
	`connection` text,
	PRIMARY KEY(`organization_id`, `workspace_id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`profile`)
);

CREATE TABLE IF NOT EXISTS `commit_checks` (
	`valid` integer NOT NULL,
	CONSTRAINT "resource_changed" CHECK(valid=1)
);

CREATE TABLE IF NOT EXISTS `connection_emails` (
	`portal` text PRIMARY KEY,
	`recipient` text NOT NULL,
	`accepted` integer NOT NULL,
	`provider_id` text NOT NULL,
	FOREIGN KEY (`portal`) REFERENCES `connection_portals`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `connection_portals` (
	`id` text PRIMARY KEY,
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`steps` text NOT NULL,
	`expires` integer NOT NULL,
	`revoked` integer,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `channel_links`(`organization_id`,`workspace_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_steps" CHECK(json_valid("connection_portals"."steps"))
);

CREATE INDEX IF NOT EXISTS `portals_by_workspace` ON `connection_portals` ("organization_id","workspace_id",expires DESC);
CREATE TABLE IF NOT EXISTS `connection_requests` (
	`portal` text PRIMARY KEY,
	`sender` text,
	`message` text,
	`recipient` text,
	`renewal` integer,
	FOREIGN KEY (`portal`) REFERENCES `connection_portals`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `conversations` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("conversations"."data"))
);

CREATE INDEX IF NOT EXISTS `conversations_by_workspace` ON `conversations` (`organization_id`,`workspace_id`,`position`);
CREATE TABLE IF NOT EXISTS `decision_targets` (
	`organization_id` text NOT NULL,
	`decision` text NOT NULL,
	`destination` text NOT NULL,
	`stage` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`organization_id`, `decision`, `stage`, `destination`),
	FOREIGN KEY (`organization_id`,`decision`) REFERENCES `review_decisions`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "target_stage" CHECK(stage in ('accepted','remaining'))
);

CREATE TABLE IF NOT EXISTS `deliveries` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`publication` text NOT NULL,
	`post` text NOT NULL,
	`workspace_id` text NOT NULL,
	`actor` text NOT NULL,
	`destination` text NOT NULL,
	`platform` text NOT NULL,
	`version` text NOT NULL,
	`content` text NOT NULL,
	`state` text NOT NULL,
	`due` integer NOT NULL,
	`lease` text,
	`lease_until` integer,
	`attempt` text NOT NULL,
	`retryable` integer DEFAULT 0 NOT NULL,
	`retries` integer DEFAULT 0 NOT NULL,
	`url` text,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`,`publication`,`post`) REFERENCES `publications`(`organization_id`,`workspace_id`,`id`,`post`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "delivery_state" CHECK(state IN ('pending','sending','cancelled','unknown','published','held','failed','needs_review')),
	CONSTRAINT "delivery_retry_limit" CHECK(retries between 0 and 5 and retryable in (0,1))
);

CREATE INDEX IF NOT EXISTS `deliveries_by_workspace` ON `deliveries` (`organization_id`,`workspace_id`,`post`);
CREATE UNIQUE INDEX IF NOT EXISTS `single_pending_delivery` ON `deliveries` (`organization_id`,`post`,`destination`,`version`) WHERE state NOT IN ('cancelled','published');
CREATE INDEX IF NOT EXISTS `publication_deliveries` ON `deliveries` (`organization_id`,`publication`);
CREATE INDEX IF NOT EXISTS `due_deliveries` ON `deliveries` (`state`,`due`);
CREATE TABLE IF NOT EXISTS `delivery_attempts` (
	`organization_id` text NOT NULL,
	`delivery` text NOT NULL,
	`id` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	PRIMARY KEY(`organization_id`, `delivery`, `id`),
	FOREIGN KEY (`organization_id`,`delivery`) REFERENCES `deliveries`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `delivery_faults` (
	`organization_id` text NOT NULL,
	`delivery` text NOT NULL,
	`outcome` text NOT NULL,
	PRIMARY KEY(`organization_id`, `delivery`),
	FOREIGN KEY (`organization_id`,`delivery`) REFERENCES `deliveries`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `guest_reviews` (
	`id` text PRIMARY KEY,
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`email` text NOT NULL,
	`scope` text NOT NULL,
	`expires` integer NOT NULL,
	`revoked` integer,
	`code_hash` text,
	`code_expires` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`session` text,
	`verified` integer,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_scope" CHECK(json_valid("guest_reviews"."scope")),
	UNIQUE(`session`)
);

CREATE INDEX IF NOT EXISTS `guest_by_workspace` ON `guest_reviews` ("organization_id","workspace_id",expires DESC);
CREATE TABLE IF NOT EXISTS `inbox_receipts` (
	`organization_id` text NOT NULL,
	`thread` text NOT NULL,
	`id` text NOT NULL,
	`remoteId` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`,`thread`) REFERENCES `inbox_sources`(`organization_id`,`thread`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `inbox_sources` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`thread` text NOT NULL,
	`accountId` text NOT NULL,
	`remoteId` text NOT NULL,
	`kind` text NOT NULL,
	PRIMARY KEY(`organization_id`, `thread`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `invitation_grants` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`role` text NOT NULL,
	`invite` text NOT NULL,
	PRIMARY KEY(`organization_id`, `invite`, `workspace_id`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`invite`) REFERENCES `organization_invites`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "workspace_role" CHECK(role IN ('Admin','Editor','Contributor','Reviewer'))
);

CREATE TABLE IF NOT EXISTS `mailbox` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`workspace_id` text,
	`recipient` text NOT NULL,
	`subject` text NOT NULL,
	`content` text NOT NULL,
	`topic` text NOT NULL,
	`created` integer NOT NULL,
	`attachment` text,
	`expires` integer,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `mailbox_timeline` ON `mailbox` (`organization_id`,`created`);
CREATE TABLE IF NOT EXISTS `media` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("media"."data"))
);

CREATE INDEX IF NOT EXISTS `media_by_workspace` ON `media` (`organization_id`,`workspace_id`,`position`);
CREATE TABLE IF NOT EXISTS `media_access` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`workspace_id` text NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`,`id`) REFERENCES `uploads`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `metrics` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("metrics"."data"))
);

CREATE INDEX IF NOT EXISTS `metrics_by_workspace` ON `metrics` (`organization_id`,`workspace_id`,`position`);
CREATE TABLE IF NOT EXISTS `observations` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`account_id` text NOT NULL,
	`post` text NOT NULL,
	`observed_at` text NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`organization_id`, `workspace_id`, `account_id`, `post`, `observed_at`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("observations"."data"))
);

CREATE INDEX IF NOT EXISTS `observations_by_post` ON `observations` (`organization_id`,`workspace_id`,`post`,`observed_at`);
CREATE TABLE IF NOT EXISTS `organization_events` (
	`sequence` integer PRIMARY KEY,
	`organization_id` text NOT NULL,
	`message` text NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX IF NOT EXISTS `organization_recent` ON `organization_events` ("organization_id",sequence DESC);
CREATE TABLE IF NOT EXISTS `organization_invites` (
	`id` text PRIMARY KEY,
	`organization_id` text NOT NULL,
	`issuer` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`digest` text NOT NULL,
	`expires` integer NOT NULL,
	`accepted` integer,
	`revoked` integer,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`issuer`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "invite_role" CHECK(role IN ('Admin','Member')),
	UNIQUE(`digest`),
	UNIQUE(`organization_id`,`id`)
);

CREATE INDEX IF NOT EXISTS `invitations_for_organization` ON `organization_invites` (`organization_id`,`email`);

CREATE TABLE IF NOT EXISTS `organization_members` (
	`organization_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`organization_id`, `user_id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "member_role" CHECK(role IN ('Owner','Admin','Member'))
);

CREATE UNIQUE INDEX IF NOT EXISTS `organization_owner` ON `organization_members` (`organization_id`) WHERE role='Owner';
CREATE INDEX IF NOT EXISTS `organizations_by_user` ON `organization_members` (`user_id`);
CREATE TABLE IF NOT EXISTS `organization_properties` (
	`organization_id` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`value` text,
	PRIMARY KEY(`organization_id`, `kind`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `organization_sessions` (
	`session_id` text PRIMARY KEY,
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`user_id`) REFERENCES `organization_members`(`organization_id`,`user_id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `organization_tokens` (
	`digest` text PRIMARY KEY,
	`session` text NOT NULL,
	`scope` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`session`) REFERENCES `session`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `organizations` (
	`id` text PRIMARY KEY,
	`revision` integer NOT NULL,
	`write_id` text NOT NULL,
	`settings` text NOT NULL
);

CREATE TABLE IF NOT EXISTS `outbox` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`topic` text NOT NULL,
	`payload` text NOT NULL,
	`due` integer NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`lease` text,
	`lease_until` integer,
	`error` text,
	`created` integer NOT NULL,
	`completed` integer,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_payload" CHECK(json_valid("outbox"."payload")),
	CONSTRAINT "job_status" CHECK(state IN ('pending','running','completed','dead'))
);

CREATE INDEX IF NOT EXISTS `outbox_due` ON `outbox` (`state`,`due`);
CREATE TABLE IF NOT EXISTS `posts` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("posts"."data")),
	UNIQUE(`organization_id`,`workspace_id`,`id`)
);

CREATE INDEX IF NOT EXISTS `posts_by_workspace` ON `posts` (`organization_id`,`workspace_id`,`position`);
CREATE INDEX IF NOT EXISTS `post_dates` ON `posts` ("organization_id","workspace_id",json_extract(data,'$.date'));
CREATE INDEX IF NOT EXISTS `post_state` ON `posts` ("organization_id","workspace_id",json_extract(data,'$.status'));

CREATE TABLE IF NOT EXISTS `promotions` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`revision` integer NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`organization_id`, `workspace_id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("promotions"."data"))
);

CREATE TABLE IF NOT EXISTS `provider_accounts` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`id` text NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`organization_id`, `workspace_id`, `id`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `channel_links`(`organization_id`,`workspace_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("provider_accounts"."data"))
);

CREATE TABLE IF NOT EXISTS `provider_jobs` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`account` text NOT NULL,
	`job` text NOT NULL,
	PRIMARY KEY(`organization_id`, `workspace_id`, `account`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `channel_links`(`organization_id`,`workspace_id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `provider_receipts` (
	`organization_id` text NOT NULL,
	`delivery` text NOT NULL,
	`remoteId` text NOT NULL,
	`platform_post_id` text,
	`request` text NOT NULL,
	PRIMARY KEY(`organization_id`, `delivery`),
	FOREIGN KEY (`organization_id`,`delivery`) REFERENCES `deliveries`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `publications` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`id` text NOT NULL,
	`actor` text NOT NULL,
	`created` integer NOT NULL,
	`post` text NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`organization_id`,`workspace_id`,`id`,`post`)
);

CREATE INDEX IF NOT EXISTS `publications_by_post` ON `publications` (`organization_id`,`workspace_id`,`post`);

CREATE TABLE IF NOT EXISTS `report_links` (
	`id` text PRIMARY KEY,
	`organization_id` text NOT NULL,
	`report` text NOT NULL,
	`workspace_id` text NOT NULL,
	`content` text NOT NULL,
	`created` integer NOT NULL,
	`expires` integer NOT NULL,
	`opened` integer,
	`revoked` integer,
	FOREIGN KEY (`organization_id`,`report`) REFERENCES `reports`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_content" CHECK(json_valid("report_links"."content"))
);

CREATE UNIQUE INDEX IF NOT EXISTS `active_report_link` ON `report_links` (`organization_id`,`report`) WHERE revoked IS NULL;
CREATE INDEX IF NOT EXISTS `report_history` ON `report_links` ("organization_id","report",created DESC);
CREATE TABLE IF NOT EXISTS `report_snapshots` (
	`organization_id` text NOT NULL,
	`report` text NOT NULL,
	`revision` integer NOT NULL,
	`content` text NOT NULL,
	PRIMARY KEY(`organization_id`, `report`, `revision`),
	FOREIGN KEY (`organization_id`,`report`) REFERENCES `reports`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `reports` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	`workspace_id` text GENERATED ALWAYS AS (CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END) VIRTUAL NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("reports"."data"))
);

CREATE UNIQUE INDEX IF NOT EXISTS `one_generated_report` ON `reports` ("organization_id","workspace_id",json_extract(data,'$.period')) WHERE json_extract(data,'$.sourceReport') IS NOT NULL;
CREATE TABLE IF NOT EXISTS `reservation_batches` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`id` text NOT NULL,
	`actor` text NOT NULL,
	`created` integer NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`organization_id`,`workspace_id`,`id`)
);

CREATE INDEX IF NOT EXISTS `batches_by_workspace` ON `reservation_batches` (`organization_id`,`workspace_id`,`created`);

CREATE TABLE IF NOT EXISTS `reservations` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`batch` text NOT NULL,
	`workspace_id` text NOT NULL,
	`post` text NOT NULL,
	`destination` text NOT NULL,
	`version` text NOT NULL,
	`local_time` text NOT NULL,
	`zone` text NOT NULL,
	`offset` text,
	`instant` integer NOT NULL,
	`publication` text,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`,`workspace_id`,`post`) REFERENCES `posts`(`organization_id`,`workspace_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`,`batch`) REFERENCES `reservation_batches`(`organization_id`,`workspace_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`workspace_id`,`publication`,`post`) REFERENCES `publications`(`organization_id`,`workspace_id`,`id`,`post`) ON UPDATE no action ON DELETE no action,
	UNIQUE(`organization_id`,`workspace_id`,`destination`,`instant`),
	UNIQUE(`organization_id`,`post`,`destination`,`version`)
);

CREATE INDEX IF NOT EXISTS `by_batch` ON `reservations` (`organization_id`,`batch`);

CREATE TABLE IF NOT EXISTS `resource_versions` (
	`organization_id` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`modified` integer NOT NULL,
	PRIMARY KEY(`organization_id`, `kind`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `review_decisions` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`id` text NOT NULL,
	`actor` text NOT NULL,
	`created` integer NOT NULL,
	`review` text NOT NULL,
	`revision` integer NOT NULL,
	`decision` text NOT NULL,
	`next_action` text NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "review_vote" CHECK(decision in ('approve','request_changes')),
	CONSTRAINT "positive_revision" CHECK(revision>0)
);

CREATE INDEX IF NOT EXISTS `by_review` ON `review_decisions` (`organization_id`,`review`,`created`);
CREATE INDEX IF NOT EXISTS `decisions_by_workspace` ON `review_decisions` (`organization_id`,`workspace_id`,`created`);
CREATE TABLE IF NOT EXISTS `session` (
	`id` text PRIMARY KEY,
	`expiresAt` integer NOT NULL,
	`token` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`userId` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`token`)
);

CREATE INDEX IF NOT EXISTS `session_owner` ON `session` (`userId`);
CREATE TABLE IF NOT EXISTS `simulated_channels` (
	`id` text PRIMARY KEY,
	`profile` text NOT NULL,
	`platform` text NOT NULL,
	`label` text NOT NULL,
	`state` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`profile`) REFERENCES `channel_links`(`profile`) ON UPDATE no action ON DELETE cascade,
	UNIQUE(`profile`,`platform`)
);

CREATE TABLE IF NOT EXISTS `simulated_events` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`topic` text NOT NULL,
	`payload` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_payload" CHECK(json_valid("simulated_events"."payload"))
);

CREATE TABLE IF NOT EXISTS `simulated_mail` (
	`id` text PRIMARY KEY,
	`recipient` text NOT NULL,
	`subject` text NOT NULL,
	`content` text NOT NULL,
	`created` integer NOT NULL
);

CREATE TABLE IF NOT EXISTS `simulated_receipts` (
	`organization_id` text NOT NULL,
	`delivery` text NOT NULL,
	`url` text NOT NULL,
	PRIMARY KEY(`organization_id`, `delivery`),
	FOREIGN KEY (`organization_id`,`delivery`) REFERENCES `deliveries`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `upload_chunks` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`sequence` integer NOT NULL,
	`content` blob NOT NULL,
	PRIMARY KEY(`organization_id`, `id`, `sequence`),
	FOREIGN KEY (`organization_id`,`id`) REFERENCES `uploads`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `uploads` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`mime` text NOT NULL,
	`content` blob NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE IF NOT EXISTS `user` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`emailVerified` integer DEFAULT 0 NOT NULL,
	`image` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	UNIQUE(`email`)
);

CREATE TABLE IF NOT EXISTS `verification` (
	`id` text PRIMARY KEY,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);

CREATE INDEX IF NOT EXISTS `verification_identifier` ON `verification` (`identifier`);
CREATE TABLE IF NOT EXISTS `workspace_grants` (
	`organization_id` text NOT NULL,
	`workspace_id` text NOT NULL,
	`role` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`organization_id`, `user_id`, `workspace_id`),
	FOREIGN KEY (`organization_id`,`workspace_id`) REFERENCES `workspaces`(`organization_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`organization_id`,`user_id`) REFERENCES `organization_members`(`organization_id`,`user_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "workspace_role" CHECK(role IN ('Admin','Editor','Contributor','Reviewer'))
);

CREATE TABLE IF NOT EXISTS `workspaces` (
	`organization_id` text NOT NULL,
	`id` text NOT NULL,
	`position` integer NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`organization_id`, `id`),
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_data" CHECK(json_valid("workspaces"."data"))
);

CREATE VIEW IF NOT EXISTS `organization_projection` AS
 SELECT w.id AS organization_id,w.revision,json_set(
 json_patch(w.settings,(SELECT json_group_object(id,value) FROM organization_properties WHERE organization_id=w.id AND kind='profile')),
 '$.preferences',json_patch(coalesce(json_extract(w.settings,'$.preferences'),'{}'),(SELECT json_group_object(id,value) FROM organization_properties WHERE organization_id=w.id AND kind='preferences')),
 '$.events',json((SELECT json_group_array(value) FROM (
 SELECT message value FROM (SELECT message FROM organization_events WHERE organization_id=w.id ORDER BY sequence DESC LIMIT 150)
 UNION ALL SELECT value FROM json_each(w.settings,'$.events') LIMIT 150)))) settings
 FROM organizations w;
