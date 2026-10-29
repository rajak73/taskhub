CREATE TYPE "public"."project_status" AS ENUM('LIVE', 'UPCOMING', 'PAUSED', 'ENDED');--> statement-breakpoint
CREATE TABLE "guide_imports" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"admin_id" text,
	"engine" text NOT NULL,
	"markdown" text NOT NULL,
	"added" integer NOT NULL,
	"updated" integer NOT NULL,
	"removed" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "status" "project_status" DEFAULT 'LIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "guide_markdown" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "guide_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "chapter" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "source_key" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "removed_from_guide_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guide_imports" ADD CONSTRAINT "guide_imports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guide_imports" ADD CONSTRAINT "guide_imports_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guide_imports_project_idx" ON "guide_imports" USING btree ("project_id","created_at");