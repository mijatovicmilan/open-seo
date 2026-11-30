CREATE TABLE `bing_daily_terms` (
	`project_id` text NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`term` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	`position` real NOT NULL,
	PRIMARY KEY(`project_id`, `kind`, `date`, `term`),
	FOREIGN KEY (`project_id`) REFERENCES `bing_connections`(`project_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `bing_daily_totals` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`clicks` integer NOT NULL,
	`impressions` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`),
	FOREIGN KEY (`project_id`) REFERENCES `bing_connections`(`project_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `bing_connections` ADD `synced_at` text;--> statement-breakpoint
ALTER TABLE `bing_connections` ADD `sync_error` text;