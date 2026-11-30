import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { sheetDestinationKey, withSheetLock } from "./sheet-coordination";

describe("Google Sheets setup coordination", () => {
  it("waits for setup only on the same tab", async () => {
    const key = sheetDestinationKey("integration-test", "Form");
    let release!: () => void;
    let started!: () => void;
    const holding = new Promise<void>((resolve) => {
      release = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      started = resolve;
    });
    const setup = withSheetLock(key, true, async () => {
      started();
      await holding;
    });
    await entered;
    let deliveryStarted = false;
    const delivery = withSheetLock(key, false, async () => {
      deliveryStarted = true;
    });
    await withSheetLock(
      sheetDestinationKey("integration-test", "Other"),
      false,
      async () => undefined,
    );
    expect(deliveryStarted).toBe(false);
    release();
    await Promise.all([setup, delivery]);
    expect(deliveryStarted).toBe(true);
  });
});
