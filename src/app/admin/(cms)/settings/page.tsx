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

export default async function SettingsPage() {
  const profile = await requireAdmin();
  const { settings, sections, faqs, activeBranches } =
    await getContentSettings();
  const defaultBranch = activeBranches.find(
    (branch) => branch.id === settings.defaultLinkBioBranchId,
  );
  const isTechnicalAdmin = profile.role === "technical_admin";
  const editDialog = (triggerLabel: string, primary = false) => (
    <FormDialog
      title="Edit standar KGJ"
      triggerLabel={triggerLabel}
      primary={primary}
    >
      <SiteSettingsForm settings={settings} activeBranches={activeBranches} />
    </FormDialog>
  );
  const groups = [
    { id: "berlaku-langsung", label: "Berlaku langsung" },
    { id: "template-halaman-baru", label: "Template halaman baru" },
    ...(isTechnicalAdmin ? [{ id: "integrasi", label: "Integrasi" }] : []),
  ];

  return (
    <div>
      <PageHeader
        title="Standar & Template KGJ"
        description="Nilai template disalin ke halaman cabang saat halaman dibuat; halaman yang sudah ada tidak ikut berubah. Pengaturan di bagian Berlaku langsung mengubah semua halaman seketika."
      />

      <nav
        aria-label="Bagian halaman ini"
        className="-mt-2 mb-8 flex flex-wrap gap-2"
      >
        {groups.map((group) => (
          <a
            key={group.id}
            href={`#${group.id}`}
            className="inline-flex min-h-10 items-center rounded-full border border-border bg-card px-4 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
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
          Berlaku langsung untuk semua halaman
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Perubahan di sini langsung tampil di halaman publik.
        </p>
        <div className="mt-4 rounded-2xl bg-card p-6 sm:p-7">
          <dl className="grid gap-5 sm:grid-cols-2">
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
          <div className="mt-6">{editDialog("Ubah pengaturan")}</div>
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
        <p className="mt-1 text-sm text-muted-foreground">
          Disalin ke halaman cabang baru. Halaman yang sudah ada tidak berubah.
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
              </Fact>
              <Fact label="Headline standar">
                {settings.headline || "Belum diisi"}
              </Fact>
              <Fact label="Tampilan profil standar">
                Nama {settings.showProfileName ? "tampil" : "sembunyi"}, judul{" "}
                {settings.showHeadline ? "tampil" : "sembunyi"}, deskripsi{" "}
                {settings.showIntroduction ? "tampil" : "sembunyi"}.
              </Fact>
              <Fact label="CTA standar">{settings.defaultCtaLabel}</Fact>
            </dl>
            <div className="mt-7">{editDialog("Edit standar KGJ", true)}</div>
          </section>
          <MediaUploadField
            entityType="site"
            entityId={settings.id}
            label="Logo"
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
