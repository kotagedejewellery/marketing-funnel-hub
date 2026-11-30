CREATE TABLE "form_meta_tracking_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"form_block_id" uuid NOT NULL,
	"pixel_id" text NOT NULL,
	"capi_access_token_encrypted" text NOT NULL,
	"capi_test_event_code_encrypted" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "form_meta_tracking_configs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "form_meta_tracking_configs" ADD CONSTRAINT "form_meta_tracking_configs_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
REVOKE ALL ON TABLE public.form_meta_tracking_configs FROM PUBLIC;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.form_meta_tracking_configs TO kgj_app;--> statement-breakpoint
CREATE POLICY kgj_app_access ON public.form_meta_tracking_configs FOR ALL TO kgj_app USING (true) WITH CHECK (true);
