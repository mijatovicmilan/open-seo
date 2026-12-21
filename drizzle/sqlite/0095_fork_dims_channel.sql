PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_hub_traffic_dims_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`dimension` text NOT NULL,
	`value` text NOT NULL,
	`channel` text DEFAULT '' NOT NULL,
	`sessions` integer NOT NULL,
	`visitors` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `dimension`, `value`, `channel`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_hub_traffic_dims_daily`("project_id", "date", "dimension", "value", "channel", "sessions", "visitors") SELECT "project_id", "date", "dimension", "value", '', "sessions", "visitors" FROM `hub_traffic_dims_daily`;--> statement-breakpoint
DROP TABLE `hub_traffic_dims_daily`;--> statement-breakpoint
ALTER TABLE `__new_hub_traffic_dims_daily` RENAME TO `hub_traffic_dims_daily`;--> statement-breakpoint
PRAGMA foreign_keys=ON;