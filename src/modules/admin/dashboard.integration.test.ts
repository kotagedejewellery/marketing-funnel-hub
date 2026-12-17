import { randomUUID } from "node:crypto";

import { eq, inArray, like, or } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const admin = vi.hoisted(() => ({
  id: "",
  displayName: "Admin uji dashboard",
  role: "admin",
}));
vi.mock("@/modules/admin/access", () => ({
  requireAdmin: vi.fn(async () => admin),
}));

import { getDatabase } from "@/lib/db/client";
import {
  adminProfiles,
  auditLogs,
  branches,
  events,
  faqs,
  formSubmissionDeliveries,
  formSubmissions,
  productBranches,
  products,
} from "@/lib/db/schema";
import {
  countFormResponsesNeedingSheetsReview,
  deleteFormResponses,
  getFormResponseManagement,
  parseFormResponseFilters,
} from "@/modules/form-submissions/management";

import { getAdminDashboard } from "./dashboard";
import { branchPageUrl } from "./tracking/data";

type Fixture = {
  run: string;
  adminId: string;
  branchIds: string[];
  productId: string;
  productBranchId: string;
  submissionIds: string[];
};

let fixture: Fixture | null = null;

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60 * 1000);
const daysAgo = (days: number) => minutesAgo(days * 24 * 60);

async function createFixture() {
  const db = getDatabase();
  const run = randomUUID().slice(0, 8);
  const adminId = randomUUID();
  const [activeId, inactiveId] = [randomUUID(), randomUUID()];
  const productId = randomUUID();
  const productBranchId = randomUUID();
  admin.id = adminId;
  fixture = {
    run,
    adminId,
    branchIds: [activeId, inactiveId],
    productId,
    productBranchId,
    submissionIds: [],
  };
  await db.insert(adminProfiles).values({
    id: adminId,
    email: `dashboard-test-${run}@example.test`,
    displayName: "Admin uji dashboard",
    role: "admin",
  });
  await db.insert(branches).values([
    {
      id: activeId,
      name: `Cabang aktif ${run}`,
      slug: `dashboard-active-${run}`,
      whatsappNumber: "628123456789",
      sortOrder: 99_998,
    },
    {
      id: inactiveId,
      name: `Cabang nonaktif ${run}`,
      slug: `dashboard-inactive-${run}`,
      whatsappNumber: "628123456789",
      sortOrder: 99_999,
      isActive: false,
    },
  ]);
  await db.insert(products).values({
    id: productId,
    name: "Produk uji dashboard",
    slug: `dashboard-product-${run}`,
    sortOrder: 99_999,
  });
  await db.insert(productBranches).values({
    id: productBranchId,
    branchId: activeId,
    productId,
    sortOrder: 0,
  });
  return fixture;
}

async function addSubmission(
  submittedAt: Date,
  delivery?: {
    status: string;
    createdAt?: Date;
    lastAttemptAt?: Date;
  },
  whatsapp?: { autoWhatsapp?: boolean; continuedAt?: Date },
) {
  const db = getDatabase();
  const id = randomUUID();
  fixture!.submissionIds.push(id);
  await db.insert(formSubmissions).values({
    id,
    branchId: fixture!.branchIds[0],
    productBranchId: fixture!.productBranchId,
    formBlockId: randomUUID(),
    formTitle: "Form uji dashboard",
    formSchema:
      whatsapp?.autoWhatsapp === undefined
        ? { fields: [] }
        : { fields: [], autoWhatsapp: whatsapp.autoWhatsapp },
    valuesEncrypted: "encrypted",
    submittedAt,
    whatsappContinuedAt: whatsapp?.continuedAt ?? null,
  });
  if (delivery)
    await db.insert(formSubmissionDeliveries).values({
      submissionId: id,
      provider: "google_sheets",
      destination: {},
      status: delivery.status,
      ...(delivery.createdAt && { createdAt: delivery.createdAt }),
      ...(delivery.lastAttemptAt && { lastAttemptAt: delivery.lastAttemptAt }),
    });
}

function pageView(eventTime: Date, pageUrl: string) {
  return {
    eventId: `${fixture!.run}-${randomUUID()}`,
    anonymousSessionId: `${fixture!.run}-session`,
    eventName: "PageView",
    eventTime,
    pageUrl,
  };
}

function contact(eventTime: Date) {
  return {
    eventId: `${fixture!.run}-${randomUUID()}`,
    anonymousSessionId: `${fixture!.run}-session`,
    eventName: "Contact",
    eventTime,
    productId: fixture!.productId,
    productCategory: "uji",
    branchId: fixture!.branchIds[0],
    branchName: `Cabang aktif ${fixture!.run}`,
    cta: "whatsapp",
  };
}

afterEach(async () => {
  if (!fixture) return;
  const db = getDatabase();
  const { adminId, branchIds, productId, productBranchId, submissionIds } =
    fixture;
  if (submissionIds.length) {
    await db
      .delete(formSubmissionDeliveries)
      .where(inArray(formSubmissionDeliveries.submissionId, submissionIds));
    await db
      .delete(formSubmissions)
      .where(inArray(formSubmissions.id, submissionIds));
  }
  await db
    .delete(events)
    .where(
      or(
        inArray(events.branchId, branchIds),
        eq(events.productId, productId),
        like(events.eventId, `${fixture.run}-%`),
      ),
    );
  await db.delete(auditLogs).where(eq(auditLogs.adminId, adminId));
  await db
    .delete(productBranches)
    .where(eq(productBranches.id, productBranchId));
  await db.delete(products).where(eq(products.id, productId));
  await db.delete(branches).where(inArray(branches.id, branchIds));
  await db.delete(adminProfiles).where(eq(adminProfiles.id, adminId));
  fixture = null;
});

describe("Google Sheets review", () => {
  it("counts and filters only failed, uncertain, or stalled deliveries", async () => {
    await createFixture();
    const before = await countFormResponsesNeedingSheetsReview();
    const now = new Date();
    await addSubmission(now, { status: "failed" });
    await addSubmission(now, { status: "unknown" });
    await addSubmission(now, { status: "pending", createdAt: minutesAgo(20) });
    await addSubmission(now, {
      status: "delivering",
      lastAttemptAt: minutesAgo(5),
    });
    // Not yet a problem: a fresh pending copy, a delivered one, none at all.
    await addSubmission(now, { status: "pending", createdAt: minutesAgo(1) });
    await addSubmission(now, { status: "delivered" });
    await addSubmission(now);

    expect((await countFormResponsesNeedingSheetsReview()) - before).toBe(4);
    const filtered = await getFormResponseManagement(
      parseFormResponseFilters({
        branchId: fixture!.branchIds[0],
        sheetsStatus: "needs_review",
      }),
    );
    expect(filtered.total).toBe(4);
  });
});

describe("WhatsApp continuation of form responses", () => {
  it("counts and filters automatic openings apart from clicks and responses that never continued", async () => {
    await createFixture();
    const now = new Date();
    await addSubmission(now, undefined, {
      autoWhatsapp: false,
      continuedAt: now,
    });
    // Opened automatically, then the visitor came back and clicked as well.
    await addSubmission(now, undefined, {
      autoWhatsapp: true,
      continuedAt: now,
    });
    await addSubmission(now, undefined, { autoWhatsapp: true });
    await addSubmission(now, undefined, { autoWhatsapp: false });
    // A response saved before the setting was recorded with it.
    await addSubmission(now);

    const branchId = fixture!.branchIds[0];
    const all = await getFormResponseManagement(
      parseFormResponseFilters({ branchId }),
    );
    expect(all.summary).toEqual({ submitted: 5, continued: 2, autoOpened: 1 });
    const totals = await Promise.all(
      (["continued", "auto", "pending"] as const).map(
        async (whatsappStatus) =>
          (
            await getFormResponseManagement(
              parseFormResponseFilters({ branchId, whatsappStatus }),
            )
          ).total,
      ),
    );
    expect(totals).toEqual([2, 1, 2]);
  });
});

describe("deleting form responses", () => {
  it("removes the selected responses with their Sheets status and records who, never what", async () => {
    const { adminId } = await createFixture();
    const db = getDatabase();
    await addSubmission(minutesAgo(5), { status: "failed" });
    await addSubmission(minutesAgo(4));
    await addSubmission(minutesAgo(3));
    const [first, second, kept] = fixture!.submissionIds;

    expect(await deleteFormResponses([first, second])).toEqual({
      ok: true,
      deleted: 2,
    });

    const remaining = await db
      .select({ id: formSubmissions.id })
      .from(formSubmissions)
      .where(inArray(formSubmissions.id, [first, second, kept]));
    expect(remaining).toEqual([{ id: kept }]);
    expect(
      await db
        .select({ id: formSubmissionDeliveries.id })
        .from(formSubmissionDeliveries)
        .where(eq(formSubmissionDeliveries.submissionId, first)),
    ).toEqual([]);
    const [audit] = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.adminId, adminId));
    expect(audit).toMatchObject({
      action: "delete",
      entityType: "form_submissions",
      changes: { deletedCount: 2, ids: [first, second] },
    });
    expect(JSON.stringify(audit.changes)).not.toContain("encrypted");
  });

  it("deletes nothing when one selected response is already gone", async () => {
    const { adminId } = await createFixture();
    const db = getDatabase();
    await addSubmission(minutesAgo(5));
    const [existing] = fixture!.submissionIds;

    expect(await deleteFormResponses([existing, randomUUID()])).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(
      await db
        .select({ id: formSubmissions.id })
        .from(formSubmissions)
        .where(eq(formSubmissions.id, existing)),
    ).toHaveLength(1);
    expect(
      await db.select().from(auditLogs).where(eq(auditLogs.adminId, adminId)),
    ).toEqual([]);
  });
});

describe("admin dashboard", () => {
  it("summarises the last seven days, what needs attention, and each page", async () => {
    const before = await getAdminDashboard();
    const { run, branchIds, adminId } = await createFixture();
    const db = getDatabase();
    await db
      .insert(events)
      .values([
        contact(minutesAgo(60)),
        contact(daysAgo(2)),
        contact(daysAgo(9)),
        pageView(minutesAgo(50), branchPageUrl(`dashboard-active-${run}`)),
        pageView(daysAgo(3), branchPageUrl(`dashboard-active-${run}`)),
        pageView(daysAgo(9), branchPageUrl(`dashboard-active-${run}`)),
      ]);
    await addSubmission(minutesAgo(30), { status: "failed" });
    await addSubmission(daysAgo(10));
    await db.insert(auditLogs).values({
      adminId,
      action: "update",
      entityType: "branch_page_builder",
      entityId: branchIds[0],
    });

    const dashboard = await getAdminDashboard();

    expect(dashboard.adminName).toBe("Admin uji dashboard");
    expect(dashboard.week.startDate <= dashboard.week.endDate).toBe(true);
    expect(dashboard.week.current.Contact - before.week.current.Contact).toBe(
      2,
    );
    expect(dashboard.week.previous.Contact - before.week.previous.Contact).toBe(
      1,
    );
    expect(
      dashboard.week.current.responses - before.week.current.responses,
    ).toBe(1);
    expect(
      dashboard.week.previous.responses - before.week.previous.responses,
    ).toBe(1);
    expect(
      dashboard.attention.sheetsReview - before.attention.sheetsReview,
    ).toBe(1);
    expect(
      dashboard.attention.inactivePages - before.attention.inactivePages,
    ).toBe(1);
    expect(dashboard.pages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: branchIds[0],
          name: `Cabang aktif ${run}`,
          isActive: true,
          opens: 2,
          contacts: 2,
        }),
        expect.objectContaining({
          id: branchIds[1],
          isActive: false,
          opens: 0,
          contacts: 0,
        }),
      ]),
    );
    expect(dashboard.recentChanges[0]).toMatchObject({
      action: "update",
      entityType: "branch_page_builder",
      adminName: "Admin uji dashboard",
      branchId: branchIds[0],
      branchName: `Cabang aktif ${run}`,
    });
  });

  it("names the branch of a change to branch data", async () => {
    const { run, branchIds, adminId } = await createFixture();
    const db = getDatabase();
    const faqId = randomUUID();
    await db.insert(faqs).values({
      id: faqId,
      branchId: branchIds[0],
      question: `Pertanyaan ${run}`,
      answer: "Jawaban",
    });
    try {
      await db.insert(auditLogs).values([
        {
          adminId,
          action: "create",
          entityType: "gallery_items",
          entityId: randomUUID(),
          changes: { branchId: branchIds[0] },
          createdAt: minutesAgo(1),
        },
        {
          adminId,
          action: "update",
          entityType: "faqs",
          entityId: faqId,
          changes: { fields: ["question"] },
        },
      ]);

      const { recentChanges } = await getAdminDashboard();

      expect(recentChanges.slice(0, 2)).toEqual([
        expect.objectContaining({
          entityType: "faqs",
          branchId: branchIds[0],
          branchName: `Cabang aktif ${run}`,
        }),
        expect.objectContaining({
          entityType: "gallery_items",
          branchId: branchIds[0],
          branchName: `Cabang aktif ${run}`,
        }),
      ]);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.adminId, adminId));
      await db.delete(faqs).where(eq(faqs.id, faqId));
    }
  });
});
