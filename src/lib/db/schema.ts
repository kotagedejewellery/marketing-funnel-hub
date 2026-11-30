import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const singletonId = "00000000-0000-0000-0000-000000000001";

export const adminProfiles = pgTable(
  "admin_profiles",
  {
    id: uuid("id").primaryKey(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash"),
    displayName: text("display_name"),
    role: text("role").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "admin_profiles_role_check",
      sql`${table.role} in ('admin', 'technical_admin')`,
    ),
  ],
).enableRLS();

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => adminProfiles.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("admin_sessions_admin_expires_idx").on(
      table.adminId,
      table.expiresAt,
    ),
  ],
).enableRLS();

export const siteSettings = pgTable(
  "site_settings",
  {
    id: uuid("id").primaryKey().default(singletonId),
    siteName: text("site_name").notNull().default("KGJ"),
    headline: text("headline"),
    introduction: text("introduction"),
    showProfileName: boolean("show_profile_name").notNull().default(true),
    showHeadline: boolean("show_headline").notNull().default(true),
    showIntroduction: boolean("show_introduction").notNull().default(true),
    logoPath: text("logo_path"),
    defaultWhatsappMessage: text("default_whatsapp_message").notNull(),
    defaultCtaLabel: text("default_cta_label").notNull(),
    privacyUrl: text("privacy_url"),
    defaultLinkBioBranchId: uuid("default_link_bio_branch_id").references(
      () => branches.id,
      { onDelete: "restrict" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "site_settings_singleton_check",
      sql`${table.id} = '00000000-0000-0000-0000-000000000001'::uuid`,
    ),
  ],
).enableRLS();

export const contentSections = pgTable(
  "content_sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id").references(() => branches.id, {
      onDelete: "restrict",
    }),
    sectionKey: text("section_key").notNull(),
    label: text("label").notNull(),
    publicTitle: text("public_title"),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    spacingAfter: text("spacing_after").notNull().default("normal"),
    showDivider: boolean("show_divider").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("content_sections_global_key_unique")
      .on(table.sectionKey)
      .where(sql`${table.branchId} is null`),
    uniqueIndex("content_sections_branch_key_unique")
      .on(table.branchId, table.sectionKey)
      .where(sql`${table.branchId} is not null`),
    check(
      "content_sections_spacing_after_check",
      sql`${table.spacingAfter} in ('compact', 'normal', 'relaxed')`,
    ),
  ],
).enableRLS();

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id").references(() => branches.id, {
      onDelete: "restrict",
    }),
    name: text("name").notNull(),
    title: text("title"),
    description: text("description"),
    bannerPath: text("banner_path"),
    targetUrl: text("target_url"),
    activeFrom: timestamp("active_from", { withTimezone: true }),
    activeUntil: timestamp("active_until", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "campaigns_date_range_check",
      sql`${table.activeUntil} is null or ${table.activeFrom} is null or ${table.activeUntil} > ${table.activeFrom}`,
    ),
    index("campaigns_visibility_idx").on(
      table.isActive,
      table.sortOrder,
      table.activeFrom.desc(),
    ),
    index("campaigns_branch_visibility_idx").on(
      table.branchId,
      table.isActive,
      table.sortOrder,
      table.activeFrom.desc(),
    ),
  ],
).enableRLS();

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    imagePath: text("image_path"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("products_active_sort_idx").on(table.isActive, table.sortOrder),
  ],
).enableRLS();

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    whatsappNumber: text("whatsapp_number").notNull(),
    ctaLabel: text("cta_label"),
    profileName: text("profile_name"),
    headline: text("headline"),
    introduction: text("introduction"),
    showProfileName: boolean("show_profile_name"),
    showHeadline: boolean("show_headline"),
    showIntroduction: boolean("show_introduction"),
    logoPath: text("logo_path"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "branches_whatsapp_number_check",
      sql`${table.whatsappNumber} ~ '^[1-9][0-9]{7,14}$'`,
    ),
  ],
).enableRLS();

export const branchMetaTrackingConfigs = pgTable(
  "branch_meta_tracking_configs",
  {
    branchId: uuid("branch_id")
      .primaryKey()
      .references(() => branches.id, { onDelete: "restrict" }),
    mode: text("mode").notNull().default("inherit"),
    pixelId: text("pixel_id"),
    datasetId: text("dataset_id"),
    capiAccessTokenEncrypted: text("capi_access_token_encrypted"),
    capiTestEventCodeEncrypted: text("capi_test_event_code_encrypted"),
    ctaMetaEvent: text("cta_meta_event"),
    pageViewEnabled: boolean("page_view_enabled").notNull().default(true),
    pageLoadMetaEvent: text("page_load_meta_event"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "branch_meta_tracking_configs_mode_check",
      sql`${table.mode} in ('inherit', 'custom', 'disabled')`,
    ),
    check(
      "branch_meta_tracking_configs_custom_values_check",
      sql`(${table.mode} = 'custom' and ${table.pixelId} is not null and ${table.datasetId} is not null and ${table.capiAccessTokenEncrypted} is not null) or (${table.mode} = 'inherit' and ${table.pixelId} is null and ${table.datasetId} is null and ${table.capiAccessTokenEncrypted} is null) or (${table.mode} = 'disabled' and ${table.pixelId} is null and ${table.datasetId} is null and ${table.capiAccessTokenEncrypted} is null and ${table.capiTestEventCodeEncrypted} is null)`,
    ),
    check(
      "branch_meta_tracking_configs_page_load_meta_event_check",
      sql`${table.pageLoadMetaEvent} is null or ${table.pageLoadMetaEvent} = 'PageView'`,
    ),
    check(
      "branch_meta_tracking_configs_cta_meta_event_check",
      sql`${table.ctaMetaEvent} is null or ${table.ctaMetaEvent} in ('ViewContent', 'AddToCart', 'AddToWishlist', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase', 'Lead', 'CompleteRegistration', 'Contact')`,
    ),
  ],
).enableRLS();

export const formMetaTrackingConfigs = pgTable("form_meta_tracking_configs", {
  id: uuid("id").primaryKey().defaultRandom(),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  formBlockId: uuid("form_block_id").notNull(),
  pixelId: text("pixel_id").notNull(),
  capiAccessTokenEncrypted: text("capi_access_token_encrypted").notNull(),
  capiTestEventCodeEncrypted: text("capi_test_event_code_encrypted"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}).enableRLS();

export const productBranches = pgTable(
  "product_branches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    displayName: text("display_name"),
    description: text("description"),
    imagePath: text("image_path"),
    showImage: boolean("show_image").notNull().default(true),
    whatsappMessageTemplate: text("whatsapp_message_template"),
    ctaLabel: text("cta_label"),
    metaEventName: text("meta_event_name"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("product_branches_product_branch_unique").on(
      table.productId,
      table.branchId,
    ),
    check(
      "product_branches_meta_event_name_check",
      sql`${table.metaEventName} is null or (${table.metaEventName} <> 'PageView' and ${table.metaEventName} ~ '^[A-Za-z][A-Za-z0-9_]{0,99}$')`,
    ),
  ],
).enableRLS();

export const links = pgTable(
  "links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id").references(() => branches.id, {
      onDelete: "restrict",
    }),
    label: text("label").notNull(),
    url: text("url").notNull(),
    linkType: text("link_type").notNull(),
    platform: text("platform"),
    iconKey: text("icon_key"),
    buttonStyle: text("button_style").notNull().default("primary"),
    metaEventName: text("meta_event_name"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "links_type_check",
      sql`${table.linkType} in ('secondary', 'social', 'cta')`,
    ),
    check(
      "links_button_style_check",
      sql`${table.buttonStyle} in ('primary', 'soft', 'outline')`,
    ),
    check(
      "links_meta_event_name_check",
      sql`${table.metaEventName} is null or (${table.metaEventName} <> 'PageView' and ${table.metaEventName} ~ '^[A-Za-z][A-Za-z0-9_]{0,99}$')`,
    ),
    index("links_branch_sort_idx").on(table.branchId, table.sortOrder),
  ],
).enableRLS();

export const pageBlocks = pgTable(
  "page_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    sectionKey: text("section_key"),
    productBranchId: uuid("product_branch_id").references(
      () => productBranches.id,
      { onDelete: "restrict" },
    ),
    linkId: uuid("link_id").references(() => links.id, {
      onDelete: "restrict",
    }),
    sortOrder: integer("sort_order").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "page_blocks_kind_check",
      sql`${table.kind} in ('section', 'product', 'link')`,
    ),
    check(
      "page_blocks_reference_check",
      sql`(
        (${table.kind} = 'section' and ${table.sectionKey} is not null and ${table.productBranchId} is null and ${table.linkId} is null)
        or (${table.kind} = 'product' and ${table.sectionKey} is null and ${table.productBranchId} is not null and ${table.linkId} is null)
        or (${table.kind} = 'link' and ${table.sectionKey} is null and ${table.productBranchId} is null and ${table.linkId} is not null)
      )`,
    ),
    uniqueIndex("page_blocks_branch_section_unique")
      .on(table.branchId, table.sectionKey)
      .where(sql`${table.kind} = 'section'`),
    uniqueIndex("page_blocks_branch_product_unique")
      .on(table.branchId, table.productBranchId)
      .where(sql`${table.kind} = 'product'`),
    uniqueIndex("page_blocks_branch_link_unique")
      .on(table.branchId, table.linkId)
      .where(sql`${table.kind} = 'link'`),
    index("page_blocks_branch_sort_idx").on(table.branchId, table.sortOrder),
  ],
).enableRLS();

export const branchPageBuilderLayouts = pgTable("branch_page_builder_layouts", {
  branchId: uuid("branch_id")
    .primaryKey()
    .references(() => branches.id, { onDelete: "restrict" }),
  draftBlocks: jsonb("draft_blocks")
    .notNull()
    .default(sql`'[]'::jsonb`),
  publishedBlocks: jsonb("published_blocks")
    .notNull()
    .default(sql`'[]'::jsonb`),
  isPublished: boolean("is_published").notNull().default(false),
  revision: integer("revision").notNull().default(0),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}).enableRLS();

export const formSubmissions = pgTable(
  "form_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    productBranchId: uuid("product_branch_id")
      .notNull()
      .references(() => productBranches.id, { onDelete: "restrict" }),
    formBlockId: uuid("form_block_id").notNull(),
    formTitle: text("form_title").notNull(),
    formSchema: jsonb("form_schema").notNull(),
    valuesEncrypted: text("values_encrypted").notNull(),
    identitySummaryEncrypted: text("identity_summary_encrypted"),
    contactSearchHash: text("contact_search_hash"),
    continuationTokenHash: text("continuation_token_hash"),
    whatsappContinuedAt: timestamp("whatsapp_continued_at", {
      withTimezone: true,
    }),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("form_submissions_branch_form_submitted_idx").on(
      table.branchId,
      table.formBlockId,
      table.submittedAt,
    ),
    index("form_submissions_submitted_id_idx").on(table.submittedAt, table.id),
    index("form_submissions_contact_search_submitted_idx").on(
      table.contactSearchHash,
      table.submittedAt,
      table.id,
    ),
  ],
).enableRLS();

export const formSubmissionDeliveries = pgTable(
  "form_submission_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => formSubmissions.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    destination: jsonb("destination").notNull(),
    status: text("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "form_submission_deliveries_provider_check",
      sql`${table.provider} = 'google_sheets'`,
    ),
    check(
      "form_submission_deliveries_status_check",
      sql`${table.status} in ('pending', 'delivering', 'delivered', 'failed', 'unknown')`,
    ),
    unique("form_submission_deliveries_submission_provider_unique").on(
      table.submissionId,
      table.provider,
    ),
    index("form_submission_deliveries_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
  ],
).enableRLS();

export const googleSheetSetupStates = pgTable(
  "google_sheet_setup_states",
  {
    destinationKey: text("destination_key").primaryKey(),
    status: text("status").notNull(),
    expectedHeaders: jsonb("expected_headers").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "google_sheet_setup_status_check",
      sql`${table.status} in ('preparing', 'unknown', 'ready')`,
    ),
  ],
).enableRLS();

export const galleryItems = pgTable(
  "gallery_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    imagePath: text("image_path").notNull(),
    title: text("title"),
    description: text("description"),
    altText: text("alt_text").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("gallery_items_branch_visibility_idx").on(
      table.branchId,
      table.isActive,
      table.sortOrder,
    ),
  ],
).enableRLS();

export const branchReviewSources = pgTable(
  "branch_review_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" })
      .unique(),
    sourceUrl: text("source_url").notNull(),
    isEnabled: boolean("is_enabled").notNull().default(false),
    minimumRating: integer("minimum_rating").notNull().default(1),
    maximumReviews: integer("maximum_reviews").notNull().default(6),
    displayMode: text("display_mode").notNull().default("automatic"),
    scrapeYear: integer("scrape_year"),
    scrapeLimit: integer("scrape_limit").notNull().default(50),
    lastScrapedAt: timestamp("last_scraped_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "branch_review_sources_minimum_rating_check",
      sql`${table.minimumRating} between 1 and 5`,
    ),
    check(
      "branch_review_sources_maximum_reviews_check",
      sql`${table.maximumReviews} between 1 and 12`,
    ),
    check(
      "branch_review_sources_display_mode_check",
      sql`${table.displayMode} in ('automatic', 'manual')`,
    ),
    check(
      "branch_review_sources_scrape_year_check",
      sql`${table.scrapeYear} is null or ${table.scrapeYear} between 2004 and 2100`,
    ),
    check(
      "branch_review_sources_scrape_limit_check",
      sql`${table.scrapeLimit} in (10, 25, 50)`,
    ),
  ],
).enableRLS();

export const branchGoogleReviews = pgTable(
  "branch_google_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "restrict" }),
    sourceHash: text("source_hash").notNull(),
    reviewerName: text("reviewer_name").notNull(),
    reviewerPhotoUrl: text("reviewer_photo_url"),
    reviewerReviewCount: integer("reviewer_review_count"),
    rating: integer("rating").notNull(),
    relativeTime: text("relative_time").notNull(),
    relativeTimeId: text("relative_time_id"),
    reviewText: text("review_text").notNull(),
    reviewTextId: text("review_text_id"),
    reviewedAt: date("reviewed_at"),
    sourceUrl: text("source_url").notNull(),
    isSelected: boolean("is_selected").notNull().default(false),
    isHidden: boolean("is_hidden").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    fetchedAt: timestamp("fetched_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("branch_google_reviews_branch_source_hash_unique").on(
      table.branchId,
      table.sourceHash,
    ),
    check(
      "branch_google_reviews_rating_check",
      sql`${table.rating} between 1 and 5`,
    ),
    check(
      "branch_google_reviews_reviewer_count_check",
      sql`${table.reviewerReviewCount} is null or ${table.reviewerReviewCount} >= 0`,
    ),
    index("branch_google_reviews_visibility_idx").on(
      table.branchId,
      table.isHidden,
      table.rating,
      table.sortOrder,
    ),
  ],
).enableRLS();

export const faqs = pgTable(
  "faqs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    branchId: uuid("branch_id").references(() => branches.id, {
      onDelete: "restrict",
    }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("faqs_branch_sort_idx").on(table.branchId, table.sortOrder),
  ],
).enableRLS();

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: text("event_id").notNull().unique(),
    anonymousSessionId: text("anonymous_session_id").notNull(),
    eventName: text("event_name").notNull(),
    eventTime: timestamp("event_time", { withTimezone: true }).notNull(),
    pageUrl: text("page_url"),
    productId: uuid("product_id").references(() => products.id, {
      onDelete: "restrict",
    }),
    branchId: uuid("branch_id").references(() => branches.id, {
      onDelete: "restrict",
    }),
    linkId: uuid("link_id").references(() => links.id, {
      onDelete: "restrict",
    }),
    productCategory: text("product_category"),
    branchName: text("branch_name"),
    linkLabel: text("link_label"),
    linkType: text("link_type"),
    cta: text("cta"),
    source: text("source"),
    campaign: text("campaign"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    utmContent: text("utm_content"),
    utmTerm: text("utm_term"),
    deviceType: text("device_type"),
    browserFamily: text("browser_family"),
    countryCode: text("country_code"),
    city: text("city"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "events_context_check",
      sql`(
        (${table.eventName} = 'PageView' and ${table.productId} is null and ${table.productCategory} is null and ${table.branchId} is null and ${table.branchName} is null and ${table.linkId} is null and ${table.linkLabel} is null and ${table.linkType} is null and ${table.cta} is null)
        or (${table.eventName} = 'ViewContent' and ${table.productId} is not null and ${table.productCategory} is not null and ${table.branchId} is null and ${table.branchName} is null and ${table.linkId} is null and ${table.linkLabel} is null and ${table.linkType} is null and ${table.cta} is null)
        or (${table.eventName} = 'Contact' and ${table.productId} is not null and ${table.productCategory} is not null and ${table.branchId} is not null and ${table.branchName} is not null and ${table.linkId} is null and ${table.linkLabel} is null and ${table.linkType} is null and ${table.cta} = 'whatsapp')
        or (${table.eventName} = 'LinkClick' and ${table.productId} is null and ${table.productCategory} is null and ${table.branchId} is not null and ${table.branchName} is not null and ${table.linkId} is not null and ${table.linkLabel} is not null and ${table.linkType} in ('secondary', 'social', 'cta') and ${table.cta} = 'link')
      )`,
    ),
    check(
      "events_device_type_check",
      sql`${table.deviceType} is null or ${table.deviceType} in ('mobile', 'tablet', 'desktop', 'other')`,
    ),
    check(
      "events_browser_family_check",
      sql`${table.browserFamily} is null or ${table.browserFamily} in ('Chrome', 'Safari', 'Firefox', 'Edge', 'Other')`,
    ),
    check(
      "events_country_code_check",
      sql`${table.countryCode} is null or ${table.countryCode} ~ '^[A-Z]{2}$'`,
    ),
    index("events_time_idx").on(table.eventTime.desc()),
    index("events_name_time_idx").on(table.eventName, table.eventTime.desc()),
    index("events_session_time_idx").on(
      table.anonymousSessionId,
      table.eventTime,
    ),
    index("events_product_time_idx").on(
      table.productId,
      table.eventTime.desc(),
    ),
    index("events_branch_time_idx").on(table.branchId, table.eventTime.desc()),
    index("events_link_time_idx").on(table.linkId, table.eventTime.desc()),
    index("events_device_time_idx").on(
      table.deviceType,
      table.eventTime.desc(),
    ),
    index("events_country_time_idx").on(
      table.countryCode,
      table.eventTime.desc(),
    ),
    index("events_utm_campaign_time_idx").on(
      table.utmCampaign,
      table.eventTime.desc(),
    ),
    index("events_utm_source_time_idx").on(
      table.utmSource,
      table.eventTime.desc(),
    ),
  ],
).enableRLS();

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  adminId: uuid("admin_id").references(() => adminProfiles.id, {
    onDelete: "restrict",
  }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id"),
  changes: jsonb("changes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}).enableRLS();
