import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BranchDirectory } from "./branch-directory";

describe("BranchDirectory", () => {
  it("lets a visitor pick an active branch page and keeps the campaign query", () => {
    render(
      <BranchDirectory
        branches={[
          {
            slug: "pusat",
            name: "Kotagede Pusat",
            headline: "Perhiasan emas & perak custom",
            logoUrl: null,
          },
          {
            slug: "jakarta",
            name: "KGJ Jakarta",
            headline: null,
            logoUrl: null,
          },
        ]}
        query="?utm_source=instagram"
      />,
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Pilih cabang Kotagede Jewellery",
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Kotagede Pusat/ }),
    ).toHaveAttribute("href", "/pusat?utm_source=instagram");
    expect(screen.getByRole("link", { name: /KGJ Jakarta/ })).toHaveAttribute(
      "href",
      "/jakarta?utm_source=instagram",
    );
    expect(screen.queryByRole("link", { name: /Masuk|admin/i })).toBeNull();
  });

  it("says so plainly when no branch page is active", () => {
    render(<BranchDirectory branches={[]} query="" />);

    expect(
      screen.getByText(
        "Belum ada halaman cabang yang aktif. Silakan kembali lagi nanti.",
      ),
    ).toBeVisible();
  });
});
