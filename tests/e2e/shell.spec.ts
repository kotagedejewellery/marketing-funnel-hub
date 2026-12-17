import { expect, test } from "@playwright/test";

// Without a chosen main branch page, the deployment root lists the active
// branches for visitors instead of sending them to the CMS login.
test("shows the branch directory at the deployment root in a real browser", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto("/");

  expect(response?.ok()).toBe(true);
  await expect(page).toHaveURL(/\/$/);
  await expect(page).toHaveTitle("Pilih cabang | Kotagede Jewellery");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Pilih cabang Kotagede Jewellery",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp/i })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("does not send a business event from the deployment root", async ({
  page,
}) => {
  const eventRequests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/events"))
      eventRequests.push(request.url());
  });

  const query =
    "?utm_source=instagram&utm_medium=paid_social&utm_campaign=wedding_september&utm_content=video_a";
  await page.goto(`/${query}`);
  await expect(
    page.getByRole("heading", { name: "Pilih cabang Kotagede Jewellery" }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");

  expect(page.url().endsWith(query)).toBe(true);
  expect(eventRequests).toHaveLength(0);
});

test("keeps the desktop Admin CMS responsive and protected", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Selamat datang kembali." }),
  ).toBeVisible();
});
