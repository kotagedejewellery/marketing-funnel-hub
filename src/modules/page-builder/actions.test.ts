import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDatabase: vi.fn(),
  requireAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  deletePublicAsset: vi.fn(),
  uploadPublicAsset: vi.fn(),
}));

vi.mock("drizzle-orm", () => ({
  and: vi.fn(),
  asc: vi.fn(),
  eq: vi.fn(),
  inArray: vi.fn(),
  isNull: vi.fn(),
  sql: (strings: TemplateStringsArray) => strings.join(""),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db/client", () => ({ getDatabase: mocks.getDatabase }));
vi.mock("@/lib/media/server", () => ({
  deletePublicAsset: mocks.deletePublicAsset,
  uploadPublicAsset: mocks.uploadPublicAsset,
}));
vi.mock("@/modules/admin/access", () => ({ requireAdmin: mocks.requireAdmin }));

import {
  discardUnpublishedBuilderDraft,
  savePageBuilder,
  uploadPageBuilderImage,
} from "./actions";

const branchId = "3f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";
const assignmentId = "4f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4";

function readRows(rows: unknown[]) {
  const query = {
    from: () => query,
    innerJoin: () => query,
    where: () => query,
    orderBy: () => Promise.resolve(rows),
    limit: () => Promise.resolve(rows),
    then: (resolve: (value: unknown[]) => unknown) => resolve(rows),
  };
  return query;
}

function databaseFor(productRows: unknown[]) {
  const rows = [
    [{ id: branchId, slug: "pusat" }],
    productRows,
    [{ sectionKey: "products" }],
  ];
  const values = vi.fn(() => ({
    onConflictDoUpdate: vi.fn().mockResolvedValue(undefined),
    onConflictDoNothing: vi.fn(() => ({
      returning: vi.fn().mockResolvedValue([{ revision: 0 }]),
    })),
  }));
  const transaction = { insert: vi.fn(() => ({ values })) };
  return {
    values,
    select: vi.fn(() => readRows(rows.shift() ?? [])),
    transaction: vi.fn(async (callback) => callback(transaction)),
  };
}

describe("page builder actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ id: "admin-1" });
  });

  it("allows a repeated active CTA reference for the same branch", async () => {
    mocks.getDatabase.mockReturnValue(databaseFor([{ id: assignmentId }]));

    const result = await savePageBuilder(branchId, [
      {
        id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "product_cta",
        assignmentId,
        width: "full",
        isVisible: true,
      },
      {
        id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "product_cta",
        assignmentId,
        width: "half",
        isVisible: true,
      },
    ]);

    expect(result).toMatchObject({ ok: true, revision: 0 });
  });

  it("rejects a CTA assignment that is unavailable for the branch", async () => {
    mocks.getDatabase.mockReturnValue(databaseFor([]));

    const result = await savePageBuilder(branchId, [
      {
        id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "product_cta",
        assignmentId,
        width: "full",
        isVisible: true,
      },
    ]);

    expect(result).toEqual({
      ok: false,
      message: "Referensi blok tidak tersedia untuk cabang ini.",
    });
  });

  it("rejects a Meta configuration change by a non-technical admin", async () => {
    mocks.requireAdmin.mockResolvedValue({ id: "admin-1", role: "admin" });
    mocks.getDatabase.mockReturnValue(databaseFor([{ id: assignmentId }]));
    const result = await savePageBuilder(branchId, [
      {
        id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "form",
        title: "Konsultasi",
        description: "",
        submitLabel: "Kirim",
        privacyNotice: "Data disimpan KGJ.",
        assignmentId,
        width: "full",
        isVisible: true,
        metaConfig: { mode: "disabled" },
        fields: [
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            name: "nama",
            label: "Nama",
            type: "text",
            placeholder: "",
            help: "",
            required: true,
            options: [],
          },
        ],
      },
    ]);
    expect(result).toEqual({
      ok: false,
      message:
        "Konfigurasi Meta Form tidak valid atau memerlukan technical admin.",
    });
  });

  it("rejects a custom Meta reference not owned by the Form", async () => {
    mocks.requireAdmin.mockResolvedValue({
      id: "admin-1",
      role: "technical_admin",
    });
    mocks.getDatabase.mockReturnValue(databaseFor([{ id: assignmentId }]));
    const result = await savePageBuilder(branchId, [
      {
        id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "form",
        title: "Konsultasi",
        description: "",
        submitLabel: "Kirim",
        privacyNotice: "Data disimpan KGJ.",
        assignmentId,
        width: "full",
        isVisible: true,
        metaConfig: {
          mode: "custom",
          configId: "7f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          pixelId: "123456",
        },
        fields: [
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            name: "nama",
            label: "Nama",
            type: "text",
            placeholder: "",
            help: "",
            required: true,
            options: [],
          },
        ],
      },
    ]);
    expect(result.ok).toBe(false);
  });

  it("rejects an image path owned by another branch", async () => {
    mocks.getDatabase.mockReturnValue(databaseFor([]));

    await expect(
      savePageBuilder(branchId, [
        {
          id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
          type: "image",
          path: "builder/6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4/7f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4.webp",
          alt: "Cincin emas",
          width: "full",
          isVisible: true,
        },
      ]),
    ).resolves.toEqual({
      ok: false,
      message: "Gambar tidak dimiliki cabang ini.",
    });
  });

  it("saves a form-only page and makes it live at once", async () => {
    const database = databaseFor([{ id: assignmentId }]);
    mocks.getDatabase.mockReturnValue(database);

    const result = await savePageBuilder(branchId, [
      {
        id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "form",
        title: "Konsultasi",
        description: "",
        submitLabel: "Kirim",
        privacyNotice: "Data disimpan KGJ.",
        assignmentId,
        fields: [
          {
            id: "6f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
            name: "nama",
            label: "Nama lengkap",
            type: "text",
            placeholder: "",
            help: "",
            required: true,
            options: [],
          },
        ],
        width: "full",
        isVisible: true,
      },
    ]);

    expect(result).toMatchObject({ ok: true, revision: 0 });
    expect(database.values).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: true }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/pusat");
  });

  it("keeps an empty canvas from replacing the live page", async () => {
    mocks.getDatabase.mockReturnValue(databaseFor([]));

    await expect(savePageBuilder(branchId, [])).resolves.toEqual({
      ok: false,
      message: "Tambahkan minimal satu blok.",
    });
  });

  it("keeps the public version when Marketing discards an old draft", async () => {
    const update = vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(() => ({
          returning: vi.fn().mockResolvedValue([{ revision: 4 }]),
        })),
      })),
    }));
    const layoutQuery = {
      from: () => layoutQuery,
      innerJoin: () => layoutQuery,
      where: () => layoutQuery,
      limit: () =>
        Promise.resolve([
          {
            slug: "pusat",
            isPublished: true,
            publishedBlocks: [],
          },
        ]),
    };
    const transaction = {
      select: vi.fn(() => layoutQuery),
      update,
      insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue(undefined) })),
    };
    mocks.getDatabase.mockReturnValue({
      transaction: vi.fn(async (callback) => callback(transaction)),
    });

    await expect(
      discardUnpublishedBuilderDraft(branchId, 3),
    ).resolves.toMatchObject({ ok: true });
    expect(update).toHaveBeenCalled();
  });

  it("uploads a validated image under the selected branch", async () => {
    const branchQuery = {
      from: () => branchQuery,
      where: () => branchQuery,
      limit: () => Promise.resolve([{ id: branchId }]),
    };
    const insert = vi.fn(() => ({
      values: vi.fn().mockResolvedValue(undefined),
    }));
    mocks.getDatabase.mockReturnValue({
      select: vi.fn(() => branchQuery),
      insert,
    });
    mocks.uploadPublicAsset.mockResolvedValue(undefined);
    const formData = new FormData();
    formData.set("branchId", branchId);
    formData.set(
      "file",
      new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
        "cincin.png",
        { type: "image/png" },
      ),
    );

    const result = await uploadPageBuilderImage(
      { ok: false, message: "" },
      formData,
    );

    expect(result).toMatchObject({
      ok: true,
      path: expect.stringMatching(new RegExp(`^builder/${branchId}/.+\\.png$`)),
    });
    expect(mocks.uploadPublicAsset).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^builder/${branchId}/.+\\.png$`)),
      expect.any(Uint8Array),
    );
    expect(insert).toHaveBeenCalled();
  });

  it("saves an unfinished free block live so the public page can hide it", async () => {
    const database = databaseFor([]);
    mocks.getDatabase.mockReturnValue(database);
    const blocks = [
      {
        id: "5f16a3d0-89d1-4f91-b982-b0a1dcf6a4d4",
        type: "image" as const,
        path: "",
        alt: "",
        width: "full" as const,
        isVisible: true,
      },
    ];

    await expect(savePageBuilder(branchId, blocks)).resolves.toMatchObject({
      ok: true,
    });
    expect(database.values).toHaveBeenCalledWith(
      expect.objectContaining({
        draftBlocks: blocks,
        publishedBlocks: blocks,
        isPublished: true,
      }),
    );
  });
});
