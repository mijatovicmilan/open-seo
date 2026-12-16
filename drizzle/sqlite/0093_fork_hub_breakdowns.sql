CREATE TABLE `hub_traffic_dims_daily` (
	`project_id` text NOT NULL,
	`date` text NOT NULL,
	`dimension` text NOT NULL,
	`value` text NOT NULL,
	`sessions` integer NOT NULL,
	`visitors` integer NOT NULL,
	PRIMARY KEY(`project_id`, `date`, `dimension`, `value`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hub_store_territory_daily` (
	`project_id` text NOT NULL,
	`store` text NOT NULL,
	`date` text NOT NULL,
	`territory` text NOT NULL,
	`impressions` integer,
	`page_views` integer,
	`downloads` integer,
	PRIMARY KEY(`project_id`, `store`, `date`, `territory`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
