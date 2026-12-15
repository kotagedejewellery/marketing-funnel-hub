import "server-only";

import { redirect } from "next/navigation";

import { getCurrentAdminProfile } from "@/modules/admin/auth";

export async function getAdminAccess() {
  const profile = await getCurrentAdminProfile();
  if (!profile) return { status: "unauthenticated" } as const;
  return { status: "authorized", profile } as const;
}

export async function requireAdmin() {
  const access = await getAdminAccess();
  if (access.status === "unauthenticated") redirect("/admin/login");
  return access.profile;
}

export async function requireTechnicalAdmin() {
  const profile = await requireAdmin();
  if (profile.role !== "technical_admin") redirect("/admin/denied");
  return profile;
}

/**
 * For JSON route handlers called with fetch: a redirect to the login page
 * would arrive as HTML, so these return null and the route answers 401.
 */
export async function getAdminForApi() {
  const access = await getAdminAccess();
  return access.status === "authorized" ? access.profile : null;
}

export function adminSessionExpiredResponse() {
  return Response.json(
    {
      ok: false,
      code: "session_expired",
      error: {
        code: "SESSION_EXPIRED",
        message: "Sesi berakhir. Masuk lagi untuk melanjutkan.",
      },
    },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
