CREATE TABLE "hub_connectors" (
	"project_id" text NOT NULL,
	"connector" text NOT NULL,
	"enabled" boolean NOT NULL,
	"credential_id" text,
	"config" text,
	"state" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "hub_connectors_project_id_connector_pk" PRIMARY KEY("project_id","connector")
);
--> statement-breakpoint
CREATE TABLE "hub_credentials" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"provider" text NOT NULL,
	"encrypted_secret" text NOT NULL,
	"hint" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hub_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"connector" text NOT NULL,
	"tick" text NOT NULL,
	"trigger" text NOT NULL,
	"status" text NOT NULL,
	"started_at" text NOT NULL,
	"finished_at" text,
	"rows_written" integer,
	"data_through" text,
	"message" text
);
--> statement-breakpoint
CREATE TABLE "hub_site_pages" (
	"project_id" text NOT NULL,
	"path" text NOT NULL,
	"url" text NOT NULL,
	"in_sitemap" boolean NOT NULL,
	"lastmod" text,
	"first_seen_at" text NOT NULL,
	"last_seen_at" text NOT NULL,
	"removed_at" text,
	CONSTRAINT "hub_site_pages_project_id_path_pk" PRIMARY KEY("project_id","path")
);
--> statement-breakpoint
CREATE TABLE "hub_crawler_daily" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"path" text NOT NULL,
	"bot" text NOT NULL,
	"operator" text NOT NULL,
	"bot_role" text NOT NULL,
	"verified" boolean NOT NULL,
	"status_class" text NOT NULL,
	"requests" integer NOT NULL,
	CONSTRAINT "hub_crawler_daily_project_id_date_path_bot_verified_status_class_pk" PRIMARY KEY("project_id","date","path","bot","verified","status_class")
);
--> statement-breakpoint
CREATE TABLE "hub_bing_ai_daily" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"citations" integer NOT NULL,
	"cited_pages" integer,
	"import_id" text NOT NULL,
	CONSTRAINT "hub_bing_ai_daily_project_id_date_pk" PRIMARY KEY("project_id","date")
);
--> statement-breakpoint
CREATE TABLE "hub_bing_ai_imports" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"kind" text NOT NULL,
	"file_name" text NOT NULL,
	"period_start" text,
	"period_end" text,
	"row_count" integer NOT NULL,
	"imported_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hub_bing_ai_pages" (
	"import_id" text NOT NULL,
	"path" text NOT NULL,
	"citations" integer NOT NULL,
	CONSTRAINT "hub_bing_ai_pages_import_id_path_pk" PRIMARY KEY("import_id","path")
);
--> statement-breakpoint
CREATE TABLE "hub_bing_ai_queries" (
	"import_id" text NOT NULL,
	"query" text NOT NULL,
	"citations" integer NOT NULL,
	"intent" text,
	"topic" text,
	CONSTRAINT "hub_bing_ai_queries_import_id_query_pk" PRIMARY KEY("import_id","query")
);
--> statement-breakpoint
CREATE TABLE "hub_bing_url_info" (
	"project_id" text NOT NULL,
	"path" text NOT NULL,
	"checked_at" text NOT NULL,
	"http_status" integer,
	"last_crawled_at" text,
	"discovered_at" text,
	CONSTRAINT "hub_bing_url_info_project_id_path_pk" PRIMARY KEY("project_id","path")
);
--> statement-breakpoint
CREATE TABLE "hub_gsc_ai_daily_pages" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"search_type" text NOT NULL,
	"path" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	CONSTRAINT "hub_gsc_ai_daily_pages_project_id_date_search_type_path_pk" PRIMARY KEY("project_id","date","search_type","path")
);
--> statement-breakpoint
CREATE TABLE "hub_gsc_ai_daily_totals" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"search_type" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	CONSTRAINT "hub_gsc_ai_daily_totals_project_id_date_search_type_pk" PRIMARY KEY("project_id","date","search_type")
);
--> statement-breakpoint
CREATE TABLE "hub_url_inspection_queue" (
	"project_id" text NOT NULL,
	"path" text NOT NULL,
	"url" text NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"reason" text,
	"enqueued_at" text NOT NULL,
	"due_at" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	CONSTRAINT "hub_url_inspection_queue_project_id_path_pk" PRIMARY KEY("project_id","path")
);
--> statement-breakpoint
CREATE TABLE "hub_url_inspections" (
	"project_id" text NOT NULL,
	"path" text NOT NULL,
	"inspected_at" text NOT NULL,
	"verdict" text NOT NULL,
	"coverage_state" text,
	"indexing_state" text,
	"robots_txt_state" text,
	"page_fetch_state" text,
	"crawled_as" text,
	"last_crawl_time" text,
	"google_canonical" text,
	"user_canonical" text,
	"rich_results_verdict" text,
	"inspection_link" text,
	CONSTRAINT "hub_url_inspections_project_id_path_inspected_at_pk" PRIMARY KEY("project_id","path","inspected_at")
);
--> statement-breakpoint
CREATE TABLE "hub_cta_clicks" (
	"project_id" text NOT NULL,
	"click_id" text NOT NULL,
	"clicked_at" text NOT NULL,
	"path" text NOT NULL,
	"landing_path" text,
	"placement" text,
	"channel" text,
	"source" text,
	CONSTRAINT "hub_cta_clicks_project_id_click_id_pk" PRIMARY KEY("project_id","click_id")
);
--> statement-breakpoint
CREATE TABLE "hub_signups" (
	"project_id" text NOT NULL,
	"click_id" text NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "hub_signups_project_id_click_id_pk" PRIMARY KEY("project_id","click_id")
);
--> statement-breakpoint
CREATE TABLE "hub_traffic_daily" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"path" text NOT NULL,
	"channel" text NOT NULL,
	"source" text NOT NULL,
	"sessions" integer NOT NULL,
	"visitors" integer NOT NULL,
	CONSTRAINT "hub_traffic_daily_project_id_date_path_channel_source_pk" PRIMARY KEY("project_id","date","path","channel","source")
);
--> statement-breakpoint
CREATE TABLE "hub_store_daily" (
	"project_id" text NOT NULL,
	"store" text NOT NULL,
	"date" text NOT NULL,
	"source_type" text NOT NULL,
	"referrer" text NOT NULL,
	"campaign" text NOT NULL,
	"impressions" integer,
	"page_views" integer,
	"downloads" integer,
	"redownloads" integer,
	CONSTRAINT "hub_store_daily_project_id_store_date_source_type_referrer_campaign_pk" PRIMARY KEY("project_id","store","date","source_type","referrer","campaign")
);
--> statement-breakpoint
CREATE TABLE "hub_revenue_daily" (
	"project_id" text NOT NULL,
	"provider" text NOT NULL,
	"date" text NOT NULL,
	"currency" text NOT NULL,
	"new_subscriptions" integer NOT NULL,
	"new_trials" integer NOT NULL,
	"trial_conversions" integer,
	"revenue" integer NOT NULL,
	"refunds" integer NOT NULL,
	"refund_count" integer NOT NULL,
	"active_subscriptions" integer,
	CONSTRAINT "hub_revenue_daily_project_id_provider_date_currency_pk" PRIMARY KEY("project_id","provider","date","currency")
);
--> statement-breakpoint
CREATE TABLE "hub_annotations" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"kind" text NOT NULL,
	"date" text NOT NULL,
	"at" text,
	"path" text,
	"title" text NOT NULL,
	"detail" text,
	"url" text,
	"severity" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hub_crux_history" (
	"project_id" text NOT NULL,
	"path" text NOT NULL,
	"form_factor" text NOT NULL,
	"period_end" text NOT NULL,
	"metric" text NOT NULL,
	"p75" real,
	"good" real,
	"poor" real,
	CONSTRAINT "hub_crux_history_project_id_path_form_factor_period_end_metric_pk" PRIMARY KEY("project_id","path","form_factor","period_end","metric")
);
--> statement-breakpoint
CREATE TABLE "hub_sentry_issues" (
	"project_id" text NOT NULL,
	"issue_id" text NOT NULL,
	"title" text NOT NULL,
	"culprit" text,
	"level" text,
	"status" text,
	"first_seen" text NOT NULL,
	"last_seen" text NOT NULL,
	"events" integer NOT NULL,
	"users" integer NOT NULL,
	"path" text,
	"release" text,
	"permalink" text,
	"scope" text DEFAULT 'web' NOT NULL,
	CONSTRAINT "hub_sentry_issues_project_id_issue_id_pk" PRIMARY KEY("project_id","issue_id")
);
--> statement-breakpoint
CREATE TABLE "hub_insights" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"path" text,
	"title" text NOT NULL,
	"body" text,
	"severity" text NOT NULL,
	"status" text NOT NULL,
	"evidence" text,
	"value" integer DEFAULT 0 NOT NULL,
	"effort" integer DEFAULT 2 NOT NULL,
	"first_seen_at" text NOT NULL,
	"last_seen_at" text NOT NULL,
	"cleared_at" text,
	"snoozed_until" text,
	"dismiss_reason" text,
	"status_changed_at" text
);
--> statement-breakpoint
ALTER TABLE "hub_connectors" ADD CONSTRAINT "hub_connectors_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_connectors" ADD CONSTRAINT "hub_connectors_credential_id_hub_credentials_id_fk" FOREIGN KEY ("credential_id") REFERENCES "public"."hub_credentials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_credentials" ADD CONSTRAINT "hub_credentials_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_runs" ADD CONSTRAINT "hub_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_site_pages" ADD CONSTRAINT "hub_site_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_crawler_daily" ADD CONSTRAINT "hub_crawler_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_bing_ai_daily" ADD CONSTRAINT "hub_bing_ai_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_bing_ai_daily" ADD CONSTRAINT "hub_bing_ai_daily_import_id_hub_bing_ai_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."hub_bing_ai_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_bing_ai_imports" ADD CONSTRAINT "hub_bing_ai_imports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_bing_ai_pages" ADD CONSTRAINT "hub_bing_ai_pages_import_id_hub_bing_ai_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."hub_bing_ai_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_bing_ai_queries" ADD CONSTRAINT "hub_bing_ai_queries_import_id_hub_bing_ai_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."hub_bing_ai_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_bing_url_info" ADD CONSTRAINT "hub_bing_url_info_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_gsc_ai_daily_pages" ADD CONSTRAINT "hub_gsc_ai_daily_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_gsc_ai_daily_totals" ADD CONSTRAINT "hub_gsc_ai_daily_totals_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_url_inspection_queue" ADD CONSTRAINT "hub_url_inspection_queue_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_url_inspections" ADD CONSTRAINT "hub_url_inspections_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_cta_clicks" ADD CONSTRAINT "hub_cta_clicks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_signups" ADD CONSTRAINT "hub_signups_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_traffic_daily" ADD CONSTRAINT "hub_traffic_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_store_daily" ADD CONSTRAINT "hub_store_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_revenue_daily" ADD CONSTRAINT "hub_revenue_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_annotations" ADD CONSTRAINT "hub_annotations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_crux_history" ADD CONSTRAINT "hub_crux_history_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_sentry_issues" ADD CONSTRAINT "hub_sentry_issues_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_insights" ADD CONSTRAINT "hub_insights_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hub_connectors_credential_idx" ON "hub_connectors" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "hub_credentials_org_provider_idx" ON "hub_credentials" USING btree ("organization_id","provider");--> statement-breakpoint
CREATE UNIQUE INDEX "hub_runs_slot_idx" ON "hub_runs" USING btree ("project_id","connector","tick");--> statement-breakpoint
CREATE INDEX "hub_runs_recent_idx" ON "hub_runs" USING btree ("project_id","connector","started_at");--> statement-breakpoint
CREATE INDEX "hub_bing_ai_imports_project_idx" ON "hub_bing_ai_imports" USING btree ("project_id","imported_at");--> statement-breakpoint
CREATE INDEX "hub_url_inspection_queue_due_idx" ON "hub_url_inspection_queue" USING btree ("project_id","due_at");--> statement-breakpoint
CREATE INDEX "hub_cta_clicks_clicked_idx" ON "hub_cta_clicks" USING btree ("project_id","clicked_at");--> statement-breakpoint
CREATE INDEX "hub_signups_created_idx" ON "hub_signups" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "hub_annotations_source_idx" ON "hub_annotations" USING btree ("project_id","source","external_id");--> statement-breakpoint
CREATE INDEX "hub_annotations_date_idx" ON "hub_annotations" USING btree ("project_id","date");--> statement-breakpoint
CREATE INDEX "hub_sentry_issues_last_seen_idx" ON "hub_sentry_issues" USING btree ("project_id","last_seen");--> statement-breakpoint
CREATE UNIQUE INDEX "hub_insights_key_idx" ON "hub_insights" USING btree ("project_id","key");--> statement-breakpoint
CREATE INDEX "hub_insights_status_idx" ON "hub_insights" USING btree ("project_id","status");