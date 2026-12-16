CREATE TABLE "hub_traffic_dims_daily" (
	"project_id" text NOT NULL,
	"date" text NOT NULL,
	"dimension" text NOT NULL,
	"value" text NOT NULL,
	"sessions" integer NOT NULL,
	"visitors" integer NOT NULL,
	CONSTRAINT "hub_traffic_dims_daily_project_id_date_dimension_value_pk" PRIMARY KEY("project_id","date","dimension","value")
);
--> statement-breakpoint
CREATE TABLE "hub_store_territory_daily" (
	"project_id" text NOT NULL,
	"store" text NOT NULL,
	"date" text NOT NULL,
	"territory" text NOT NULL,
	"impressions" integer,
	"page_views" integer,
	"downloads" integer,
	CONSTRAINT "hub_store_territory_daily_project_id_store_date_territory_pk" PRIMARY KEY("project_id","store","date","territory")
);
--> statement-breakpoint
ALTER TABLE "hub_traffic_dims_daily" ADD CONSTRAINT "hub_traffic_dims_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_store_territory_daily" ADD CONSTRAINT "hub_store_territory_daily_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;