import { FormDialog } from "@/components/admin/form-dialog";
import { FaqManager } from "@/components/admin/faq-manager";
import { SectionList } from "@/components/admin/section-list";
import { SiteSettingsForm } from "@/components/admin/site-settings-form";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { GoogleSheetsIntegrationCard } from "@/components/admin/google-sheets-integration-card";
import { serverEnv } from "@/lib/env/server";
import { getContentSettings } from "@/modules/admin/content/data";
import { requireAdmin } from "@/modules/admin/access";
import { publicAssetUrl } from "@/modules/public-content/links";

export default async function SettingsPage() {
  const profile = await requireAdmin();
  const { settings, sections, faqs, activeBranches } =
    await getContentSettings();
  const defaultBranch = activeBranches.find(
    (branch) => branch.id === settings.defaultLinkBioBranchId,
  );

  return (
    <div>
      <h1 className="font-serif text-4xl sm:text-5xl">
        Standar &amp; Template KGJ
      </h1>
      <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
        Template untuk halaman cabang baru. Saat cabang dibuat, nilai di sini
        disalin ke halamannya; perubahan di sini tidak mengubah halaman yang
        sudah ada, kecuali halaman utama Link Bio dan URL kebijakan privasi yang
        berlaku langsung.
      </p>
      <div className="mt-8 grid gap-4 xl:grid-cols-2">
        <section
          className="rounded-2xl bg-card p-6 sm:p-8"
          aria-labelledby="settings-summary"
        >
          <h2 id="settings-summary" className="font-serif text-2xl font-bold">
            Identitas &amp; standar KGJ
          </h2>
          <p className="mt-4 text-sm font-semibold text-muted-foreground">
            Nama merek
          </p>
          <p className="mt-1 break-words text-xl font-bold">
            {settings.siteName}
          </p>
          <p className="mt-5 text-sm font-semibold text-muted-foreground">
            Headline standar
          </p>
          <p className="mt-1 break-words">
            {settings.headline || "Belum diisi"}
          </p>
          <p className="mt-5 text-sm font-semibold text-muted-foreground">
            Tampilan profil standar
          </p>
          <p className="mt-1 break-words">
            Nama {settings.showProfileName ? "tampil" : "sembunyi"}, judul{" "}
            {settings.showHeadline ? "tampil" : "sembunyi"}, deskripsi{" "}
            {settings.showIntroduction ? "tampil" : "sembunyi"}.
          </p>
          <p className="mt-5 text-sm font-semibold text-muted-foreground">
            CTA standar
          </p>
          <p className="mt-1 break-words">{settings.defaultCtaLabel}</p>
          <p className="mt-5 text-sm font-semibold text-muted-foreground">
            Halaman utama Link Bio
          </p>
          <p className="mt-1 break-words">
            {defaultBranch
              ? `${defaultBranch.name} (/${defaultBranch.slug})`
              : "Belum ditentukan"}
          </p>
          <div className="mt-8">
            <FormDialog
              title="Edit standar KGJ"
              triggerLabel="Edit standar KGJ"
              primary
            >
              <SiteSettingsForm
                settings={settings}
                activeBranches={activeBranches}
              />
            </FormDialog>
          </div>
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
        {profile.role === "technical_admin" && (
          <GoogleSheetsIntegrationCard
            serviceAccountEmail={
              serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL ?? null
            }
            isConfigured={Boolean(
              serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL &&
              serverEnv.GOOGLE_SHEETS_SERVICE_ACCOUNT_PRIVATE_KEY,
            )}
          />
        )}
      </div>
      <div className="mt-6 [&>section]:mt-0">
        <SectionList sections={sections} />
      </div>
      <FaqManager faqs={faqs} sharedTemplate />
    </div>
  );
}
