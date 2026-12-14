-- Phase 2 builder simplification (approved by the owner on 14 December 2026):
-- "Standar & Template KGJ" is copied into a branch once, and the application
-- stops inheriting it. This migration gives every existing branch its own copy
-- of the values it renders today. It only fills empty values and inserts
-- missing rows; it never deletes or overwrites a value a branch already owns,
-- so the public pages render exactly as before.

-- Profile, logo, and CTA label. Mirrors loadScopedContent: `||` treats NULL and
-- blank text as inherited; visibility and the CTA label inherit only on NULL.
-- profile_name reproduces branchPageTitle(site_name, branch name).
UPDATE "branches" AS b
SET
  "profile_name" = CASE
    WHEN NULLIF(b."profile_name", '') IS NOT NULL THEN b."profile_name"
    WHEN btrim(s."site_name", E' \t\r\n') = '' THEN btrim(b."name", E' \t\r\n')
    WHEN btrim(b."name", E' \t\r\n') = '' THEN btrim(s."site_name", E' \t\r\n')
    WHEN position(
      lower(btrim(s."site_name", E' \t\r\n'))
      IN lower(btrim(b."name", E' \t\r\n'))
    ) > 0 THEN btrim(b."name", E' \t\r\n')
    ELSE btrim(s."site_name", E' \t\r\n') || ' ' || btrim(b."name", E' \t\r\n')
  END,
  "headline" = COALESCE(NULLIF(b."headline", ''), s."headline"),
  "introduction" = COALESCE(NULLIF(b."introduction", ''), s."introduction"),
  "show_profile_name" = COALESCE(b."show_profile_name", s."show_profile_name"),
  "show_headline" = COALESCE(b."show_headline", s."show_headline"),
  "show_introduction" = COALESCE(b."show_introduction", s."show_introduction"),
  "logo_path" = COALESCE(NULLIF(b."logo_path", ''), s."logo_path"),
  "cta_label" = COALESCE(b."cta_label", s."default_cta_label"),
  "updated_at" = now()
FROM "site_settings" AS s
WHERE s."id" = '00000000-0000-0000-0000-000000000001'
  AND (
    NULLIF(b."profile_name", '') IS NULL
    OR NULLIF(b."headline", '') IS NULL
    OR NULLIF(b."introduction", '') IS NULL
    OR b."show_profile_name" IS NULL
    OR b."show_headline" IS NULL
    OR b."show_introduction" IS NULL
    OR NULLIF(b."logo_path", '') IS NULL
    OR b."cta_label" IS NULL
  );
--> statement-breakpoint

-- WhatsApp message: resolveWhatsappCta inherits only on NULL.
UPDATE "product_branches" AS pb
SET
  "whatsapp_message_template" = s."default_whatsapp_message",
  "updated_at" = now()
FROM "site_settings" AS s
WHERE s."id" = '00000000-0000-0000-0000-000000000001'
  AND pb."whatsapp_message_template" IS NULL;
--> statement-breakpoint

-- Sections: a branch without its own rows rendered the shared set. Copies get
-- consecutive sort_order values in the order the app reads (sort_order, id),
-- so ties in the shared set keep their visible order.
INSERT INTO "content_sections" (
  "branch_id", "section_key", "label", "public_title", "sort_order",
  "is_active", "spacing_after", "show_divider"
)
SELECT
  b."id", g."section_key", g."label", g."public_title",
  (row_number() OVER (PARTITION BY b."id" ORDER BY g."sort_order", g."id") - 1)::integer,
  g."is_active", g."spacing_after", g."show_divider"
FROM "branches" AS b
CROSS JOIN "content_sections" AS g
WHERE g."branch_id" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "content_sections" AS own WHERE own."branch_id" = b."id"
  );
--> statement-breakpoint

-- FAQs: a branch without its own rows rendered the shared FAQs, ordered the
-- same way as the sections above.
INSERT INTO "faqs" ("branch_id", "question", "answer", "sort_order", "is_active")
SELECT
  b."id", g."question", g."answer",
  (row_number() OVER (PARTITION BY b."id" ORDER BY g."sort_order", g."id") - 1)::integer,
  g."is_active"
FROM "branches" AS b
CROSS JOIN "faqs" AS g
WHERE g."branch_id" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "faqs" AS own WHERE own."branch_id" = b."id");
