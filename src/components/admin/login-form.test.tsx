import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { LoginForm } from "./login-form";

describe("LoginForm", () => {
  it("marks both fields invalid when the credentials are rejected", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ message: "Email atau kata sandi tidak sesuai." }),
          { status: 401 },
        ),
      );
    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "admin@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "salah" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Masuk ke CMS" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email atau kata sandi tidak sesuai.",
    );
    for (const name of ["Email", "Kata sandi"]) {
      const field = screen.getByLabelText(name);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription(
        "Email atau kata sandi tidak sesuai.",
      );
    }
    expect(screen.getByLabelText("Kata sandi")).toHaveFocus();
  });

  it("keeps the fields valid when the network fails", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("offline"));
    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "admin@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Kata sandi"), {
      target: { value: "rahasia" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Masuk ke CMS" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Masuk belum berhasil.",
    );
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "false",
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Masuk ke CMS" }),
      ).toHaveFocus(),
    );
  });
});
