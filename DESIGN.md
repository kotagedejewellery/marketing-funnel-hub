---
name: Kotagede Jewellery Link Bio and Admin CMS
description: Shared boutique visual language for the public Link Bio and CMS.
colors:
  canvas-ivory: "#f7f2e9"
  card-ivory: "#fffdf9"
  ink-charcoal: "#28211c"
  dark-cocoa: "#352720"
  on-dark-cream: "#fffaf1"
  on-dark-muted: "#f0e7db"
  bronze: "#845422"
  bronze-soft: "#f3dfb9"
  secondary-sand: "#eee5d8"
  muted-ink: "#675c51"
  border-sand: "#ded2c1"
  public-canvas-grey: "#f1f3f5"
  public-cta-black: "#0e0d0d"
typography:
  display:
    fontFamily: "Bricolage Grotesque, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.4rem, 6vw, 5rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Bricolage Grotesque, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
  title:
    fontFamily: "Bricolage Grotesque, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
  body:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: 1.75
  label:
    fontFamily: "Manrope, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
rounded:
  media: "0.75rem"
  card: "1rem"
  pill: "9999px"
components:
  whatsapp-action:
    backgroundColor: "{colors.ink-charcoal}"
    textColor: "{colors.on-dark-cream}"
    rounded: "{rounded.pill}"
    padding: "0.5rem 1.25rem"
  hero-action:
    backgroundColor: "{colors.bronze-soft}"
    textColor: "{colors.dark-cocoa}"
    rounded: "{rounded.pill}"
    padding: "0 1.5rem"
  surface-card:
    backgroundColor: "{colors.card-ivory}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.card}"
    padding: "1.5rem"
  featured-card:
    backgroundColor: "{colors.bronze-soft}"
    textColor: "{colors.ink-charcoal}"
    rounded: "{rounded.card}"
    padding: "1.25rem"
  dark-summary:
    backgroundColor: "{colors.dark-cocoa}"
    textColor: "{colors.on-dark-cream}"
    rounded: "{rounded.card}"
    padding: "1.5rem"
---

# Design System: Kotagede Jewellery Link Bio and Admin CMS

## Overview

**Creative North Star: "Boutique Choice Board / Working Studio"**

The public Link Bio is a compact boutique choice board; the CMS is a clear working studio. Both use the owner-approved Playful SaaS direction through warm ivory, charcoal, and bronze, expressive headings, calm fields of color, and rounded modular panels. The public surface keeps products and direct branch WhatsApp actions prominent; the admin surface prioritizes scannable content state and editing routes.

**Key Characteristics:**

- Shared warm palette across public and admin surfaces.
- Unequal bento panels, softly rounded cards, and pill-shaped actions.
- Branch gallery imagery is independent from product WhatsApp actions.
- State motion is light, with reduced-motion fallbacks.

## Colors

Charcoal anchors the hierarchy, warm ivory keeps the CMS canvas quiet, and bronze marks emphasis and focus. The same scoped colors are defined for `.kgj-public` and `.kgj-admin` in `src/app/globals.css`; the public Link Bio overrides only its page background (cool grey) and its WhatsApp product blocks (near-black), following the owner's October–November 2026 Link Bio customisation.

### Primary

- **Ink Charcoal** (`colors.ink-charcoal`): main text and CMS primary actions.
- **Dark Cocoa** (`colors.dark-cocoa`): the admin sidebar and the public profile monogram.
- **Public CTA Black** (`colors.public-cta-black`): every public WhatsApp product block and primary public link button.
- **Bronze** (`colors.bronze`): focus outline, hover emphasis, and action text.
- **Soft Bronze** (`colors.bronze-soft`): featured product, campaign/quick-access panels, and light hero action.

### Neutral

- **Canvas Ivory** (`colors.canvas-ivory`): CMS page background.
- **Public Canvas Grey** (`colors.public-canvas-grey`): public Link Bio page background, set on `.kgj-public`.
- **Card Ivory** (`colors.card-ivory`): standard cards, campaign panel, account panel, and secondary links.
- **Secondary Sand** (`colors.secondary-sand`): muted supporting surface, including image fallback ground.
- **Muted Ink** (`colors.muted-ink`): supporting text.
- **Border Sand** (`colors.border-sand`): quiet dividers in product branches, activity, and footer.
- **On-Dark Cream / Muted** (`colors.on-dark-cream`, `colors.on-dark-muted`): type on dark panels.

## Typography

**Public Link Bio:** Inter, provided by `next/font/google`, is used for every rendered text role: display, heading, CTA, body, and label, with a system sans fallback. **Admin CMS:** Bricolage Grotesque remains the display font, while Manrope remains the body and label font. Both retain the system sans fallback.

- **Public Link Bio:** Inter applies within `.kgj-public` to every text role, including display and heading utilities used by CTA cards, reviews, FAQ, galleries, and the profile.
- **Display** (`typography.display`): reserved for prominent editorial headings in the admin CMS; use Bricolage Grotesque.
- **Headline** (`typography.headline`): section and dashboard headings in the admin CMS; responsive headings enlarge at the `sm` breakpoint and use Bricolage Grotesque.
- **Title** (`typography.title`): product, campaign, and panel headings in the admin CMS; use Bricolage Grotesque.
- **Body** (`typography.body`): introduction, descriptions, and explanatory text in the admin CMS; use Manrope and mute it when subordinate.
- **Label** (`typography.label`): actions and card labels in the admin CMS; use Manrope, bold without all-caps styling.

## Layout

The public page is mobile-first within a centered `max-w-3xl` container. When no main page is chosen, the root shows **Pilih cabang Kotagede Jewellery**: a centered heading and one ivory card per active branch (logo or initials, name, headline, chevron). It uses 1rem side padding, increasing at `sm`, with 1.5rem/2rem top padding and a consistent 2.5rem/3.5rem rhythm between rendered sections. The profile logo has its own visible-state control but remains pinned above the ordered profile and content sections. Every public section heading (gallery, products, links, Google reviews, FAQ, and a title-only section) is centered, serif bold with tight leading; a title alignment chosen in the builder still overrides that default. A links or social-media title is hidden while no visible link of that kind is placed on the page (in a builder layout, a link must be placed as its own block); the products title stays and shows its empty-state message. Content inside a section, such as FAQ questions and answers, keeps its own alignment. The flow is deliberately linear: logo, compact centered profile, single featured content block, branch-owned product gallery, full-width product WhatsApp list, FAQ, optional links, and footer. A single gallery image is centered; two or more images become an automatic horizontal scroll-snap carousel on mobile with a visible next-card edge and a concise interaction hint. It advances every three seconds, pauses for pointer, focus, hidden-page, and reduced-motion states, and returns to a static grid at `sm`. Additional images appear through the native **Lihat semua koleksi** disclosure and follow the same responsive rule. Gallery content is independent from the ordered CTA products.

The admin shell is desktop-oriented: at `lg` a dark sidebar (16rem) is fixed flush to the left edge and runs the full viewport height, and the content beside it uses the full remaining width with 2.5rem side padding (3rem at `2xl`). The sidebar collapses to a 4.5rem icon rail, and the choice persists per browser in a `path=/admin` cookie so the server renders the same width on reload. There is no persistent desktop header card, and account access sits at the foot of the sidebar. Every CMS page opens with one shared page header (serif bold H1, optional one-sentence description capped at 65ch, primary action on the right, optional breadcrumb). The dashboard reads top to bottom: a **7 hari terakhir** panel of four metrics (Link Bio dibuka, Klik WhatsApp, Rasio klik WhatsApp, Respons Form) separated by thin vertical rules, each with its comparison to the previous seven days in words (a percentage only when the previous week had at least 20, otherwise the previous count, for example **Naik dari 6 pada 7 hari sebelumnya**); then the page list, where each page shows its opens and WhatsApp clicks for the week, with a right column from `xl` holding recent changes under a soft-bronze **Perlu perhatian** panel that links straight to the filtered work (Google Sheets responses needing review, a missing active home page, inactive pages) or says everything is normal. Analytics is a separate operational surface. Its daily trend opens scrolled to the latest day on narrow screens, and its tables shrink their column minimums below `sm` so every value stays inside the card. Its filters fold behind one **Ubah filter** button below `lg` that names the current range and branch; **Respons Form** folds its filters the same way, naming the active filters (or **Semua respons**) while the removable filter chips stay visible. Its **Ringkasan periode** panel uses the dashboard's four-metric pattern and the same words (**Rasio klik WhatsApp**, comparisons such as **Naik dari 0 pada periode sebelumnya**), followed by daily event bars, ranked data tables, and event-detail filters show stored PageView, ViewContent, Contact, and LinkClick facts. Comparison copy sits inside each metric rather than creating decorative indicators; panel explanations are one plain sentence, and the device, browser, country, and city rankings are four flat list panels across the full width from `xl`. Every admin panel heading is serif bold at `text-2xl`. Event attribution presents source, campaign, and—only when the saved UTM contains them—**Set iklan** and **Iklan** in one readable cell; CMS labels are Indonesian (**Atribusi iklan**, **Kampanye**). Provider data is visually isolated and carries explicit not-connected/error states. Below `lg`, a sticky slim bar holds the menu button, brand, and account; the menu opens the same labelled navigation in a native modal drawer from the left, and cards stack. Observed card gaps are 1rem, rising to 1.25rem in the public product grid at `sm`.

## Elevation & Depth

Most surfaces are flat and distinguished by color or a thin border. The public header action has a small diffuse shadow; the admin sidebar is flat. Action links and summary tiles lift slightly on hover. These are accents to the otherwise flat card system, not a universal card shadow.

## Shapes

Cards and large panels have soft 1rem corners (`rounded.card`); gallery image wells use 0.75rem (`rounded.media`). Primary actions use full pill ends (`rounded.pill`). On desktop the admin sidebar is a flush rectangle without rounded or cut ends; its active destination sits in a self-contained ivory rounded row (a rounded square when collapsed) without extending outside the sidebar. Thin sand-colored borders separate branch rows, activity rows, quick links, and the footer. Public image panels clip to their card silhouette.

## Components

### Actions

- **Primary WhatsApp:** a normal, final `wa.me` anchor directly visible for each eligible product; near-black (`colors.public-cta-black`) fill, cream text, WhatsApp icon, product name, supporting description, and CTA label in one full-width rounded block. Hover lifts by 0.125rem; keyboard focus receives an offset outline. Reduced-motion removes the transition.
- **Profile action:** a compact charcoal pill below the branch profile, scrolling directly to products when products exist.
- **Secondary links:** full-width ivory cards with bold labels; the background becomes soft bronze on hover.

### Cards and containers

- **Featured campaign:** a single 4:5 banner image with its own optional public title and description beneath it. When a destination exists, the image itself is the accessible link; campaigns without an image do not create an empty panel.
- **Product gallery:** a branch-owned collection of 4:5 images with optional title and description. It has no product assignment, CTA, WhatsApp destination, or tracking behavior. One item is centered; two or more run as an automatic CSS scroll-snap carousel on mobile before returning to a grid at `sm`. Its browser scrollbar is visually hidden without disabling manual scrolling. Six items appear initially; native disclosure reveals the rest. Autoplay pauses for manual interaction, focus, page invisibility, and reduced motion.
- **Product CTA list:** every eligible assigned product is represented exactly once as a direct WhatsApp action. CTA copy and ordering remain independent from gallery imagery.
- **Google review cards:** a separate optional source-backed section uses warm ivory cards with reviewer avatar, name, review-count detail, amber stars, Indonesian relative time, and Indonesian review text derived at import. A single review stays static; two or more become a one-card scroll-snap carousel at every viewport, advancing every three seconds with manual swipe/scroll and no pagination indicator. The browser scrollbar remains hidden and every card stretches to the carousel's tallest card, preserving all review text while keeping slides aligned. Autoplay pauses for interaction, focus, tab invisibility, and reduced motion. The Google Maps source remains available only to CMS configuration and import; it is not a public Link Bio action. Original Google text remains available only in the CMS for verification.
- **Admin lists:** pages, profiles, and recent changes are dense border-separated rows inside one ivory card rather than floating subcards. The Halaman Link Bio list adds a GET search only when there are more than six pages, and hides Naik/Turun while a search is active. Each row shows **Kelola halaman**, **Pratinjau**, and, for an inactive page, **Aktifkan kembali**; the less used CMS ordering and the deactivate/delete control sit in a **⋯** menu (**Aksi lain untuk {nama}**) that closes on Escape or an outside click and returns focus to its trigger; its panel opens toward whichever side of the trigger fits and always stays 16px inside the screen.
- **Status badges:** one small pill pattern for state: ivory with a green dot for active, sand for muted, bronze for environment/accent, and rose for attention. State is always written in words beside the dot.
- **Standar & Template KGJ:** grouped into **Berlaku untuk semua Link Bio**, **Template untuk halaman baru**, and (technical admin only) **Integrasi**. A quiet **Langsung ke:** row of underlined text links jumps between them; it is styled unlike buttons because it changes nothing. Each group has its own dialog that shows and saves only that group's fields: **Ubah pengaturan semua halaman** (Halaman utama and the privacy URL, saved with **Simpan pengaturan semua halaman**) and **Edit template** (identity, profile visibility, and WhatsApp standards, saved with **Simpan template**). The live group names how many active Link Bio pages it changes; the template group says it is copied once at creation, names how many existing branch pages it leaves unchanged, and links to **Halaman Link Bio**. The template summary shows every template value: brand name with the resulting new-page profile name, headline, description, profile visibility (with a note when a part set to show is still empty), and a **Standar WhatsApp** block that says the CTA label is copied to new branches while the standard message is used for every new WhatsApp button, existing branches included. The template logo card says it is copied to new branches only. Each row of the section-order template shows only pill **Naik**, **Turun**, **Sembunyikan/Tampilkan**, and **Atur**; **Atur** expands the public title, spacing, and divider under the row with one **Simpan**.
- **Diagnostik:** Meta CAPI log categories are a two-column list, code on the left and its meaning on the right.

### Navigation and disclosure

The public surface has no separate website-style navigation header. Its first section is the branch profile itself: one logo, branch name, optional title/description, and a product jump action only when products are present. Product contact actions are visible without disclosure; FAQ entries retain native `details`/`summary`. No consent panel or privacy-preference control is rendered; the optional footer privacy link remains the disclosure route. The admin sidebar is dark, flush to the left edge, and full viewport height on desktop. Destinations are labelled and grouped under sentence-case headings (**Kelola**: Dashboard, Halaman Link Bio, Respons Form; **Pantau**: Analytics; **Pengaturan**: Standar & Template KGJ, plus Profil admin and Diagnostik for technical admins only). Respons Form shows the count of responses needing Google Sheets review; collapsed, it becomes a dot and the count stays in the accessible name. **Lihat Link Bio** opens the public page in a new tab. Collapsed, the rail shows icons with hover/focus tooltips and group dividers. The sidebar foot shows the signed-in name and role; it opens a small panel with sign-out, separate from navigation links. A **Ciutkan/Lebarkan navigasi** control sits at the foot. On smaller screens the same navigation opens from the menu button as a drawer that closes on navigation, Escape, or backdrop click.

### Admin forms

Create and edit forms open in a native modal dialog from their list or summary. The dialog has a visible title, close control, keyboard Escape behavior, and scrollable content; validation remains on the form and server. A successful save closes the dialog and shows a brief toast; a failed save shows a dismissible toast while keeping the dialog and its inputs open.

Numeric order fields are not exposed in CMS forms. New items append to the end, edits retain their position, and compact Naik/Turun controls sit with each list item's actions. Campaign controls say **Naikkan prioritas** and **Turunkan prioritas** because the highest visible item wins when eligible schedules overlap. Shared product types have no independent public order; each branch's WhatsApp-button list controls placement.

Branch pages own their values: **Standar & Template KGJ** is copied into a branch when it is created, and template copy says it changes only new pages, except the two settings grouped under **Berlaku untuk semua Link Bio** (Halaman utama Link Bio and the privacy URL), which apply to every live page. Branch logos offer **Gunakan logo template KGJ** only when the template has a logo different from the branch's, and its dialog previews that logo. Fields that copy a template value when left empty say so. Branch-product presentation still names the **jenis produk bersama** or the branch CTA label it falls back to. Gallery and featured-content uploads use a 1080 × 1350 px (4:5) recommendation to match their public frame; logo uploads remain 800 × 800 px (1:1).

The **Halaman Link Bio** list is the single entry point for creating a branch page. Its branch editor owns branch identity, WhatsApp destination, page content, gallery, product placement, and branch-specific CTA presentation. **Galeri Produk** owns visual items and **Tombol WhatsApp** owns product assignment and contact copy; neither repeats the other's controls. **Respons Form** is a dedicated top-level operational table: metadata remains scannable, filters and CSV use the same query, the main filter row holds Cabang, Form, the date range, and **Terapkan filter** while CTA WhatsApp, Status WhatsApp, and Google Sheets fold under **Filter lainnya** (open, with an active count, when one is in use), each active filter appears as a removable label beside **Reset filter**, and **Export CSV (maks. 1.000)** sits in the page header beside the counts (replaced by "Belum ada respons untuk diekspor." when nothing matches; the Analytics event export follows the same rule), and encrypted visitor answers appear only after an explicit detail action. Test, spam, or customer-requested responses are removed only by hand: row checkboxes with **Pilih semua respons di halaman ini** reveal an outlined destructive **Hapus terpilih (n)**, and the detail dialog offers **Hapus respons ini**; both open the shared count-aware destructive dialog with **Batal** focused first. Responses are never deleted automatically. From `xl` the list is a six-column table that fits without horizontal scrolling (selection, Waktu as date over time, Pengisi, Form & cabang, Status combining WhatsApp follow-up and the Google Sheets copy, and Aksi stacked with **Lihat data pengisi** first); below `xl` each response is a card whose details sit in two columns from `sm`. Shared product types are selected, created, and secondarily maintained inside the Tombol WhatsApp panel instead of receiving a competing top-level navigation destination. Legacy branch and product-library routes redirect into the Halaman Link Bio flow.

The branch Link Bio editor is a single **Builder Link Bio** workspace, not a builder followed by a second stack of management cards. It follows the Taplink editing model: one header card that holds the breadcrumb, public address, page status, and **Edit informasi halaman** above the builder title and its undo/redo/data actions, then two areas. The first is a phone-width canvas whose blocks resemble their public rendering (WhatsApp blocks as charcoal pills, links as ivory pills, text as text), with drag-and-drop, keyboard **Naik/Turun**, and touch-drag alternatives. An **Edit/Pratinjau** toggle swaps that canvas for a preview of the live page. From `sm` the preview sits in a 390px phone frame; below `sm` the admin screen is already a phone, so the frame drops its device border and spans the canvas width. The second area is the contextual block inspector; from `xl` it stays in view (sticky, scrolling on its own) while the canvas scrolls. On narrower screens the inspector stacks below the canvas; below `xl`, picking a canvas block moves focus and scroll to **Pengaturan blok**, and a **Kembali ke kanvas** link returns to that block. Upload fields shown inside the inspector drop their own card and heading. A new block lands above the Footer, so the Footer stays last; a Footer block itself is added at the end. A dashed **Tambah blok** pill at the foot of the canvas opens the **Blok baru** native modal: a two-column (three from `sm`) grid of icon tiles drawn as one 1.5-stroke SVG set — Teks, Tombol WhatsApp, Tautan, Logo, Profil, Banner, Gambar, Galeri, FAQ, Ulasan Google, Form, Pemisah, and Footer. Each tile names its purpose in one line. An inactive section's tile says it is not yet active; choosing it activates the section and adds it to the canvas. A section block that is no longer active offers **Aktifkan section** in the inspector. Tombol WhatsApp and Tautan open their existing data managers. An active button or link created in a manager inside the builder is placed on the canvas above the Footer once the refreshed data includes it, and the manager stays open; the data row then reads, for example, **3 aktif · 2 di halaman** when some active items are not on the page. The builder names this data **Tombol WhatsApp** everywhere (drawer row, **Atur tombol WhatsApp**, Form target). **Teks** is one block with a **Judul/Paragraf** style toggle; heading levels and width are not offered, except that a stored half-width block shows a control to return to full width. Title-only list blocks are no longer offered, and pages created from 16 Dec 2026 also start without them; older pages keep the ones they had. In **Standar & Template KGJ**, the public-title field of the Tombol WhatsApp, Tautan tambahan, and Media sosial rows carries a note that it only applies to older pages. The always-discoverable **Semua data halaman** is a native modal drawer: it moves keyboard focus into the drawer, restores it on close, supports Escape, and keeps the background inert. It is one list of rows in page order (name, a one-line status, **Dipakai di halaman** or **Belum dipakai**, and a chevron); a row opens that data's manager in place, under the drawer's own **Atur …** title: the manager drops its card and its own visible heading there, while a dialog opened from the manager keeps its visible title. Branch-wide settings (Tracking Meta, Respons form) sit apart under **Pengaturan cabang** as the same chevron rows (Respons form is a link to its page). The Tracking panel states that it does not change the public page and, for a non-technical admin, reads **Lihat Tracking Meta** and "hanya-baca". A placed button or link that becomes inactive keeps its own name on the canvas, header, and inspector. On open, the builder moves focus to a canvas block only when a Form is requested by link. The block inspector uses one pill tablist for every block: **Isi** for content, **Tampilan** for presets, and for Form a third **Pengiriman & tracking** tab; HTML has only Isi and a spacer only Tampilan. Tabs follow the WAI-ARIA pattern (arrow keys move between tabs). Tombol WhatsApp, Tautan, Profil, Logo, and the live Konten unggulan show their own data form inside Isi, saved directly like the drawer forms. Tampilan offers preset toggle groups, checkboxes, and selects only, never free colour pickers; an unset preset keeps the established look, so existing pages do not change. The edit canvas mirrors the chosen presets in schematic form: button style and alignment, text size, image ratio, corners and caption, and per-section shapes (logo size and shape, profile alignment, gallery grid or carousel, FAQ card or line, footer layout), each with a one-line summary such as **Grid · 6 foto awal**. Button styles stay in the KGJ palette: charcoal pill (Hitam), soft secondary (Lembut), foreground outline (Garis), and for links an ivory card (Kartu). Status reports describe content eligible for public rendering, not merely stored rows. The canvas saves valid changes automatically after a short idle delay, and a saved change is live: states read **Menyimpan...**, **Tersimpan dan tayang**, and recoverable failures. There is no draft or publish control. A block that is saved but not yet complete is marked **Belum tampil** on the canvas, and the header counts such blocks with a **Perbaiki** action. A Konten unggulan, Galeri, Ulasan Google, or FAQ section whose data is still empty is marked the same way with the reason (for example **belum ada foto galeri aktif.**). A page holding an old unpublished draft shows a one-time accent-bordered notice with **Terbitkan draft lama** and **Pakai versi publik**. An open source dialog emits a dedicated refresh so its catalog and preview update without discarding pending canvas state. Existing pages without a builder layout seed the canvas from their active public order. The preview disables public tracking/navigation. Source-data dialogs intentionally retain their established direct-save behaviour, so their updated canonical content appears in preview and public rendering immediately.

The **Ulasan Google** manager keeps source URL and display settings in a controlled form so saved values immediately remain visible. Imported reviews present compact row controls for manual selection and hiding; one shared save action writes all pending display changes. Separate row-selection checkboxes open a count-aware permanent-delete dialog that names the irreversible result, focuses **Batal** first, and locks while deletion is pending, preventing accidental cleanup of genuine reviews while making dummy imports quick to remove.

Internal navigation receives a thin bronze progress line only while a new route is pending; slow route segments use concise skeletons that preserve the page silhouette. Server actions retain their explicit Indonesian pending labels and add a small inline spinner inside the active button. Motion respects reduced-motion preferences, and external destinations—especially the direct WhatsApp anchor—are never delayed by a custom loading layer.

## Do's and Don'ts

### Do:

- **Do** reuse the shared ivory, charcoal, and bronze roles across public and admin surfaces.
- **Do** keep gallery imagery independent from product CTA eligibility.
- **Do** load the public logo and the first large image in page order (campaign banner or first gallery photo) eagerly; every later image stays lazy.
- **Do** name the branch on every dashboard change that belongs to one, and give charts a visible scale.
- **Do** keep WhatsApp actions visibly primary and directly navigable.
- **Do** retain visible focus and reduced-motion treatments on interactive elements.

### Don't:

- **Don't** add a competing generic SaaS accent color or decorative treatment that outranks product choice.
- **Don't** turn the public surface into a multi-step funnel before WhatsApp.
- **Don't** imply every card is elevated; most observed panels are flat.
- **Don't** add testimonial/review UI until its separate data and integration work is approved.
