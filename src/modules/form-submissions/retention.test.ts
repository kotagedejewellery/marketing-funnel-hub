import { describe, expect, it } from "vitest";

import { formSubmissionRetentionCutoff } from "./retention";

describe("formSubmissionRetentionCutoff", () => {
  it("keeps form responses for exactly 180 days, not six calendar months", () => {
    expect(
      formSubmissionRetentionCutoff(new Date("2026-12-14T09:00:00.000Z")),
    ).toEqual(new Date("2026-06-17T09:00:00.000Z"));
  });
});
