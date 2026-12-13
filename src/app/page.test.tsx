import { expect, test, vi } from "vitest";
import Home from "@/app/page";

const { mockRedirect } = vi.hoisted(() => ({
  mockRedirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

test("Root route redirects directly to /dashboard for internal usage", () => {
  expect(() => Home()).toThrow("NEXT_REDIRECT:/dashboard");
  expect(mockRedirect).toHaveBeenCalledWith("/dashboard");
});
