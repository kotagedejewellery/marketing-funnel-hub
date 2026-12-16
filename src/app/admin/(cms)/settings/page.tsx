import type { Metadata } from "next";
import Link from "next/link";
import { FaqManager } from "@/components/admin/faq-manager";
import { FormDialog } from "@/components/admin/form-dialog";
import { GoogleSheetsIntegrationCard } from "@/components/admin/google-sheets-integration-card";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { PageHeader } from "@/components/admin/page-header";
import { SectionList } from "@/components/admin/section-list";
import { SiteSettingsForm } from "@/components/admin/site-settings-form";
import { serverEnv } from "@/lib/env/server";
import { requireAdmin } from "@/modules/admin/access";
import { getContentSettings } from "@/modules/admin/content/data";
import { branchPageTitle } from "@/modules/public-content/branch-title";
import { publicAssetUrl } from "@/modules/public-content/links";

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words">{children}</dd>
    </div>
  );
}

export const metadata: Metadata = { title: "Standar & Template KGJ" };

export default async function SettingsPage() {
  const profile = await requireAdmin();
  const { settings, sections, faqs, activeBranches, branchCount } =
    await getContentSettings();
  const defaultBranch = activeBranches.find(
    (branch) => branch.id === settings.defaultLinkBioBranchId,
  );
  const isTechnicalAdmin = profile.role === "technical_admin";
  const settingsDialog = (scope: "live" | "template") => (
    <FormDialog
      title={
        scope === "live"
          ? "Pengaturan semua Link Bio"
          : "Edit template halaman baru"
      }
      triggerLabel={
        scope === "live" ? "Ubah pengaturan semua halaman" : "Edit template"
      }
      primary={scope === "template"}
    >
      <SiteSettingsForm
        scope={scope}
        settings={settings}
        activeBranches={activeBranches}
      />
    </FormDialog>
  );
  // A profile part set to show with no standard text stays empty on new pages.
  const emptyShownParts = [
    settings.showHeadline && !settings.headline && "headline",
    settings.showIntroduction && !settings.introduction && "deskripsi",
  ].filter(Boolean);
  const emptyShownNote = emptyShownParts.length
    ? `${emptyShownParts.join(" dan ")} diatur tampil tetapi masih kosong, jadi belum terlihat di halaman cabang baru.`
    : "";
  const groups = [
    { id: "berlaku-langsung", label: "Semua Link Bio" },
    { id: "template-halaman-baru", label: "Template halaman baru" },
    ...(isTechnicalAdmin ? [{ id: "integrasi", label: "Integrasi" }] : []),
  ];

  return (
    <div>
      <PageHeader
        title="Standar & Template KGJ"
        description="Bagian Semua Link Bio langsung mengubah setiap halaman. Template hanya disalin saat halaman cabang dibuat; halaman yang sudah ada tidak ikut berubah."
      />

      <nav
        aria-label="Bagian halaman ini"
        className="-mt-2 mb-8 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm"
      >
        <span className="text-muted-foreground">Langsung ke:</span>
        {groups.map((group) => (
          <a
            key={group.id}
            href={`#${group.id}`}
            className="inline-flex min-h-10 items-center font-semibold underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {group.label}
          </a>
        ))}
      </nav>

      <section
        id="berlaku-langsung"
        aria-labelledby="live-heading"
        className="scroll-mt-24"
      >
        <h2 id="live-heading" className="font-serif text-2xl font-bold">
          Berlaku untuk semua Link Bio
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Perubahan langsung tampil di {activeBranches.length} Link Bio aktif:
          alamat utama (/) dan tautan privasi di footer.
        </p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6 rounded-2xl bg-card p-6 sm:p-7">
          <dl className="grid flex-1 gap-5 sm:grid-cols-2 lg:max-w-4xl">
            <Fact label="Halaman utama Link Bio (/)">
              {defaultBranch
                ? `${defaultBranch.name} (/${defaultBranch.slug})`
                : "Belum ditentukan"}
            </Fact>
            <Fact label="URL kebijakan privasi">
              {settings.privacyUrl ? (
                <span className="break-all">{settings.privacyUrl}</span>
              ) : (
                "Belum diisi"
              )}
            </Fact>
          </dl>
          {settingsDialog("live")}
        </div>
      </section>

      <section
        id="template-halaman-baru"
        aria-labelledby="template-heading"
        className="mt-12 scroll-mt-24"
      >
        <h2 id="template-heading" className="font-serif text-2xl font-bold">
          Template untuk halaman baru
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
          Disalin satu kali saat cabang dibuat.{" "}
          {branchCount > 0 ? (
            <>
              {branchCount} halaman cabang yang sudah ada tidak berubah; ubah
              lewat{" "}
              <Link
                href="/admin/link-bio"
                className="font-semibold text-foreground underline underline-offset-4"
              >
                Halaman Link Bio
              </Link>
              .
            </>
          ) : (
            "Belum ada halaman cabang."
          )}
        </p>
        <div className="mt-4 grid gap-5 xl:grid-cols-2">
          <section
            className="rounded-2xl bg-card p-6 sm:p-7"
            aria-labelledby="identity-heading"
          >
            <h3 id="identity-heading" className="font-serif text-2xl font-bold">
              Identitas &amp; standar KGJ
            </h3>
            <dl className="mt-5 grid gap-5">
              <Fact label="Nama merek">
                <span className="text-lg font-bold">{settings.siteName}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  Nama profil cabang baru: {settings.siteName} + nama cabang,
                  misalnya {branchPageTitle(settings.siteName, "Pusat")}.
                </span>
              </Fact>
              <Fact label="Headline standar">
                {settings.headline || "Belum diisi"}
              </Fact>
              <Fact label="Deskripsi standar">
                {settings.introduction ? (
                  <span className="line-clamp-3">{settings.introduction}</span>
                ) : (
                  "Belum diisi"
                )}
              </Fact>
              <Fact label="Tampilan profil standar">
                Nama {settings.showProfileName ? "tampil" : "sembunyi"}, judul{" "}
                {settings.showHeadline ? "tampil" : "sembunyi"}, deskripsi{" "}
                {settings.showIntroduction ? "tampil" : "sembunyi"}.
                {emptyShownNote && (
                  <span className="mt-2 block border-l-2 border-[var(--kgj-accent)] pl-3 text-sm text-muted-foreground">
                    {emptyShownNote.charAt(0).toUpperCase() +
                      emptyShownNote.slice(1)}
                  </span>
                )}
              </Fact>
            </dl>
            <div className="mt-6 border-t border-border pt-5">
              <h4 className="font-semibold">Standar WhatsApp</h4>
              <dl className="mt-4 grid gap-5">
                <Fact label="Label CTA standar">
                  {settings.defaultCtaLabel}
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Disalin ke cabang baru.
                  </span>
                </Fact>
                <Fact label="Pesan WhatsApp standar">
                  {settings.defaultWhatsappMessage}
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Dipakai setiap kali tombol WhatsApp baru dibuat, termasuk di
                    cabang yang sudah ada. Tombol yang sudah ada tidak berubah.
                  </span>
                </Fact>
              </dl>
            </div>
            <div className="mt-7">{settingsDialog("template")}</div>
          </section>
          <MediaUploadField
            entityType="site"
            entityId={settings.id}
            label="Logo"
            note="Disalin ke cabang baru. Logo cabang yang sudah ada tidak berubah."
            previewUrl={publicAssetUrl(
              serverEnv.MEDIA_PUBLIC_BASE_URL,
              settings.logoPath,
            )}
          />
        </div>
        <div className="mt-5 grid gap-5 [&>section]:mt-0">
          <SectionList sections={sections} />
          <FaqManager faqs={faqs} sharedTemplate />
        </div>
      </section>

      {isTechnicalAdmin && (
        <section
          id="integrasi"
          aria-labelledby="integration-heading"
          className="mt-12 scroll-mt-24"
        >
          <h2
            id="integration-heading"
            className="font-serif text-2xl font-bold"
          >
            Integrasi
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Khusus admin teknis.
          </p>
          <div className="mt-4">
            <GoogleSheetsIntegrationCard
              serviceAccountEmail={
                serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL ?? null
              }
              isConfigured={Boolean(
                serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL &&
                serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_PRIVATE_KEY,
              )}
            />
          </div>
        </section>
      )}
    </div>
  );
}
