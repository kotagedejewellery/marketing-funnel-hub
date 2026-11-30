CREATE TABLE "google_sheet_setup_states" (
	"destination_key" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"expected_headers" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_sheet_setup_status_check" CHECK ("google_sheet_setup_states"."status" in ('preparing', 'unknown', 'ready'))
);
--> statement-breakpoint
ALTER TABLE "google_sheet_setup_states" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE public.google_sheet_setup_states FROM PUBLIC;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.google_sheet_setup_states TO kgj_app;
--> statement-breakpoint
CREATE POLICY kgj_app_access ON public.google_sheet_setup_states FOR ALL TO kgj_app USING (true) WITH CHECK (true);
