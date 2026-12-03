CREATE TABLE "resumes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" uuid NOT NULL,
	"title" text DEFAULT 'Untitled Resume' NOT NULL,
	"public" boolean DEFAULT false NOT NULL,
	"content" jsonb DEFAULT '{}' NOT NULL,
	"photo_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "resumes_owner_updated_idx" ON "resumes" ("owner_id","updated_at" DESC NULLS LAST);