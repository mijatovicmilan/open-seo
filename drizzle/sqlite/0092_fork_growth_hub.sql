CREATE TABLE `hub_connectors` (
	`project_id` text NOT NULL,
	`connector` text NOT NULL,
	`enabled` integer NOT NULL,
	`credential_id` text,
	`config` text,
	`state` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	PRIMARY KEY(`project_id`, `connector`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`credential_id`) REFERENCES `hub_credentials`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `hub_connectors_credential_idx` ON `hub_connectors` (`credential_id`);--> statement-breakpoint
CREATE TABLE `hub_credentials` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`provider` text NOT NULL,
	`encrypted_secret` text NOT NULL,
	`hint` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_credentials_org_provider_idx` ON `hub_credentials` (`organization_id`,`provider`);--> statement-breakpoint
CREATE TABLE `hub_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`connector` text NOT NULL,
	`tick` text NOT NULL,
	`trigger` text NOT NULL,
	`status` text NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	`rows_written` integer,
	`data_through` text,
	`message` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_runs_slot_idx` ON `hub_runs` (`project_id`,`connector`,`tick`);--> statement-breakpoint
CREATE INDEX `hub_runs_recent_idx` ON `hub_runs` (`project_id`,`connector`,`started_at`);--> statement-breakpoint
CREATE TABLE `hub_site_pages` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`url` text NOT NULL,
	`in_sitemap` integer NOT NULL,
	`lastmod` text,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`removed_at` text,
	PRIMARY KEY(`project_id`, `path`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_crawler_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`path` text NOT NULL,
	`bot` text NOT NULL,
	`operator` text NOT NULL,
	`bot_role` text NOT NULL,
	`verified` integer NOT NULL,
	`status_class` text NOT NULL,
	`requests` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `path`, `bot`, `verified`, `status_class`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_bing_ai_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`citations` integer NOT NULL,
	`cited_pages` integer,
	`import_id` text NOT NULL,
	PRIMARY KEY(`project_id`, `date`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`import_id`) REFERENCES `hub_bing_ai_imports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_bing_ai_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`kind` text NOT NULL,
	`file_name` text NOT NULL,
	`period_start` text,
	`period_end` text,
	`row_count` integer NOT NULL,
	`imported_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_bing_ai_imports_project_idx` ON `hub_bing_ai_imports` (`project_id`,`imported_at`);--> statement-breakpoint
CREATE TABLE `hub_bing_ai_pages` (
	`import_id` text NOT NULL,
	`path` text NOT NULL,
	`citations` integer NOT NULL,
	PRIMARY KEY(`import_id`, `path`),
	FOREIGN KEY (`import_id`) REFERENCES `hub_bing_ai_imports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_bing_ai_queries` (
	`import_id` text NOT NULL,
	`query` text NOT NULL,
	`citations` integer NOT NULL,
	`intent` text,
	`topic` text,
	PRIMARY KEY(`import_id`, `query`),
	FOREIGN KEY (`import_id`) REFERENCES `hub_bing_ai_imports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_bing_url_info` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`checked_at` text NOT NULL,
	`http_status` integer,
	`last_crawled_at` text,
	`discovered_at` text,
	PRIMARY KEY(`project_id`, `path`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_gsc_ai_daily_pages` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`search_type` text NOT NULL,
	`path` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `search_type`, `path`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_gsc_ai_daily_totals` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`search_type` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `search_type`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_url_inspection_queue` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`url` text NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`reason` text,
	`enqueued_at` text NOT NULL,
	`due_at` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	PRIMARY KEY(`project_id`, `path`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_url_inspection_queue_due_idx` ON `hub_url_inspection_queue` (`project_id`,`due_at`);--> statement-breakpoint
CREATE TABLE `hub_url_inspections` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`inspected_at` text NOT NULL,
	`verdict` text NOT NULL,
	`coverage_state` text,
	`indexing_state` text,
	`robots_txt_state` text,
	`page_fetch_state` text,
	`crawled_as` text,
	`last_crawl_time` text,
	`google_canonical` text,
	`user_canonical` text,
	`rich_results_verdict` text,
	`inspection_link` text,
	PRIMARY KEY(`project_id`, `path`, `inspected_at`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_cta_clicks` (
	`project_id` text NOT NULL,
	`click_id` text NOT NULL,
	`clicked_at` text NOT NULL,
	`path` text NOT NULL,
	`landing_path` text,
	`placement` text,
	`channel` text,
	`source` text,
	PRIMARY KEY(`project_id`, `click_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_cta_clicks_clicked_idx` ON `hub_cta_clicks` (`project_id`,`clicked_at`);--> statement-breakpoint
CREATE TABLE `hub_signups` (
	`project_id` text NOT NULL,
	`click_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`project_id`, `click_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_signups_created_idx` ON `hub_signups` (`project_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `hub_traffic_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`path` text NOT NULL,
	`channel` text NOT NULL,
	`source` text NOT NULL,
	`sessions` integer NOT NULL,
	`visitors` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `path`, `channel`, `source`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_store_daily` (
	`project_id` text NOT NULL,
	`store` text NOT NULL,
	`date` text NOT NULL,
	`source_type` text NOT NULL,
	`referrer` text NOT NULL,
	`campaign` text NOT NULL,
	`impressions` integer,
	`page_views` integer,
	`downloads` integer,
	`redownloads` integer,
	PRIMARY KEY(`project_id`, `store`, `date`, `source_type`, `referrer`, `campaign`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_revenue_daily` (
	`project_id` text NOT NULL,
	`provider` text NOT NULL,
	`date` text NOT NULL,
	`currency` text NOT NULL,
	`new_subscriptions` integer NOT NULL,
	`new_trials` integer NOT NULL,
	`trial_conversions` integer,
	`revenue` integer NOT NULL,
	`refunds` integer NOT NULL,
	`refund_count` integer NOT NULL,
	`active_subscriptions` integer,
	PRIMARY KEY(`project_id`, `provider`, `date`, `currency`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_annotations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`source` text NOT NULL,
	`external_id` text NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`at` text,
	`path` text,
	`title` text NOT NULL,
	`detail` text,
	`url` text,
	`severity` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_annotations_source_idx` ON `hub_annotations` (`project_id`,`source`,`external_id`);--> statement-breakpoint
CREATE INDEX `hub_annotations_date_idx` ON `hub_annotations` (`project_id`,`date`);--> statement-breakpoint
CREATE TABLE `hub_crux_history` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`form_factor` text NOT NULL,
	`period_end` text NOT NULL,
	`metric` text NOT NULL,
	`p75` real,
	`good` real,
	`poor` real,
	PRIMARY KEY(`project_id`, `path`, `form_factor`, `period_end`, `metric`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_sentry_issues` (
	`project_id` text NOT NULL,
	`issue_id` text NOT NULL,
	`title` text NOT NULL,
	`culprit` text,
	`level` text,
	`status` text,
	`first_seen` text NOT NULL,
	`last_seen` text NOT NULL,
	`events` integer NOT NULL,
	`users` integer NOT NULL,
	`path` text,
	`release` text,
	`permalink` text,
	`scope` text DEFAULT 'web' NOT NULL,
	PRIMARY KEY(`project_id`, `issue_id`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hub_sentry_issues_last_seen_idx` ON `hub_sentry_issues` (`project_id`,`last_seen`);--> statement-breakpoint
CREATE TABLE `hub_insights` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`path` text,
	`title` text NOT NULL,
	`body` text,
	`severity` text NOT NULL,
	`status` text NOT NULL,
	`evidence` text,
	`value` integer DEFAULT 0 NOT NULL,
	`effort` integer DEFAULT 2 NOT NULL,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`cleared_at` text,
	`snoozed_until` text,
	`dismiss_reason` text,
	`status_changed_at` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hub_insights_key_idx` ON `hub_insights` (`project_id`,`key`);--> statement-breakpoint
CREATE INDEX `hub_insights_status_idx` ON `hub_insights` (`project_id`,`status`);