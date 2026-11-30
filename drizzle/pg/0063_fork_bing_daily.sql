CREATE TABLE "bing_daily_terms" (
	"project_id" text NOT NULL,
	"kind" text NOT NULL,
	"date" text NOT NULL,
	"term" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" real NOT NULL,
	CONSTRAINT "bing_daily_terms_project_id_kind_date_term_pk" PRIMARY KEY("project_id","kind","date","term")
);
--> statement-breakpoint
CREATE TABLE "bing_daily_totals" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	CONSTRAINT "bing_daily_totals_project_id_date_pk" PRIMARY KEY("project_id","date")
);
--> statement-breakpoint
ALTER TABLE "bing_connections" ADD COLUMN "synced_at" text;--> statement-breakpoint
ALTER TABLE "bing_connections" ADD COLUMN "sync_error" text;--> statement-breakpoint
ALTER TABLE "bing_daily_terms" ADD CONSTRAINT "bing_daily_terms_project_id_bing_connections_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."bing_connections"("project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bing_daily_totals" ADD CONSTRAINT "bing_daily_totals_project_id_bing_connections_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."bing_connections"("project_id") ON DELETE cascade ON UPDATE no action;