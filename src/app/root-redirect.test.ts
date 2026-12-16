import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  redirect,
  connection,
  loadDefaultLinkBioSlug,
  loadActiveBranchDirectory,
  renderBranchLinkBio,
} = vi.hoisted(() => ({
  redirect: vi.fn(),
  connection: vi.fn(),
  loadDefaultLinkBioSlug: vi.fn(),
  loadActiveBranchDirectory: vi.fn(),
  renderBranchLinkBio: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/server", () => ({ connection }));
vi.mock("@/modules/public-content/data", () => ({
  loadDefaultLinkBioSlug,
  loadActiveBranchDirectory,
}));
vi.mock("@/modules/public-content/render", () => ({ renderBranchLinkBio }));

import HomePage from "./page";

describe("root route", () => {
  beforeEach(() => {
    redirect.mockReset();
    connection.mockResolvedValue(undefined);
    loadDefaultLinkBioSlug.mockReset();
    renderBranchLinkBio.mockReset();
  });

  it("renders the configured main branch at the deployment root", async () => {
    loadDefaultLinkBioSlug.mockResolvedValue("yogyakarta");
    renderBranchLinkBio.mockResolvedValue("Yogyakarta");

    await HomePage({ searchParams: Promise.resolve({}) });

    expect(renderBranchLinkBio).toHaveBeenCalledWith("yogyakarta");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("lists the active branch pages when no main branch is configured", async () => {
    loadDefaultLinkBioSlug.mockResolvedValue(null);
    loadActiveBranchDirectory.mockResolvedValue([
      { slug: "pusat", name: "Kotagede Pusat", headline: null, logoUrl: null },
    ]);

    const page = await HomePage({
      searchParams: Promise.resolve({ utm_source: "instagram" }),
    });

    expect(redirect).not.toHaveBeenCalled();
    expect(page.props).toEqual({
      branches: [
        {
          slug: "pusat",
          name: "Kotagede Pusat",
          headline: null,
          logoUrl: null,
        },
      ],
      query: "?utm_source=instagram",
    });
  });
});
