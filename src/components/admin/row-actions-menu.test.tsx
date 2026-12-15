import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RowActionsMenu } from "./row-actions-menu";

describe("RowActionsMenu", () => {
  it("keeps rarely used actions out of the row until asked", () => {
    render(
      <RowActionsMenu label="Aksi lain untuk Solo">
        <button type="button">Nonaktifkan halaman</button>
      </RowActionsMenu>,
    );
    const trigger = screen.getByRole("button", {
      name: "Aksi lain untuk Solo",
    });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Nonaktifkan halaman" }),
    ).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Nonaktifkan halaman" }),
    ).toBeVisible();
  });

  it("closes on Escape and returns focus to its trigger", () => {
    render(
      <RowActionsMenu label="Aksi lain untuk Solo">
        <button type="button">Naik</button>
      </RowActionsMenu>,
    );
    const trigger = screen.getByRole("button", {
      name: "Aksi lain untuk Solo",
    });
    fireEvent.click(trigger);

    fireEvent.keyDown(document, { key: "Escape" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  it("closes when the admin clicks elsewhere", () => {
    render(
      <>
        <p>Di luar</p>
        <RowActionsMenu label="Aksi lain untuk Solo">
          <button type="button">Naik</button>
        </RowActionsMenu>
      </>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Aksi lain untuk Solo" }),
    );

    fireEvent.pointerDown(screen.getByText("Di luar"));

    expect(
      screen.getByRole("button", { name: "Aksi lain untuk Solo" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it.each([
    // Trigger on the right of a wide row: the panel hangs to its left.
    { width: 1440, left: 1300, expected: "-276px" },
    // Trigger on the left of a tablet row: the panel opens to its right.
    { width: 768, left: 275, expected: "0px" },
    // Phone: neither side fits, so the panel stays 16px inside the screen.
    { width: 390, left: 250, expected: "-196px" },
  ])(
    "keeps the panel inside a $width px screen",
    ({ width, left, expected }) => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: width,
      });
      const panelWidth = Math.min(320, width - 32);
      const rect = (x: number, w: number) =>
        ({
          left: x,
          right: x + w,
          width: w,
          top: 0,
          bottom: 44,
          height: 44,
        }) as DOMRect;
      const original = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () {
        return this.getAttribute("role") === "group"
          ? rect(0, panelWidth)
          : rect(left, 44);
      };
      try {
        render(
          <RowActionsMenu label="Aksi lain untuk Solo">
            <button type="button">Naik</button>
          </RowActionsMenu>,
        );
        fireEvent.click(
          screen.getByRole("button", { name: "Aksi lain untuk Solo" }),
        );

        expect(screen.getByRole("group")).toHaveStyle({ left: expected });
      } finally {
        Element.prototype.getBoundingClientRect = original;
      }
    },
  );
});
