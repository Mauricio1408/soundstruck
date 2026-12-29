// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it, vi } from "vitest";

vi.mock("../state/AuthProvider", () => ({
  AuthProvider: ({ children }: { children: unknown }) => children,
  useAuth: () => ({ user: null, loading: false, configured: true, error: null, clearError: () => {} }),
}));
vi.mock("../audio/usePitch", () => ({ usePitch: () => ({ start: async () => true, stream: null }) }));
vi.mock("../audio/useMedia", () => ({ useMedia: () => ({ recordedUrl: null, recordedMime: "" }) }));

import { routes } from "./routes";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;

it("sends a signed-out visitor to sign-in once, remembering where they were going", async () => {
  const router = createMemoryRouter(routes, { initialEntries: ["/studio?song=ode"] });
  let toSignIn = 0;
  router.subscribe((s) => {
    if (s.location.pathname === "/auth" && ++toSignIn > 20) router.dispose();
  });
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(<RouterProvider router={router} />));
  await act(async () => void (await new Promise((r) => setTimeout(r, 600))));
  expect(toSignIn).toBe(1);
  expect(router.state.location.state).toMatchObject({ from: "/studio?song=ode" });
  await act(async () => root.unmount());
});
