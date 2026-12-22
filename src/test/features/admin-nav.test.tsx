import CaptureGuide from "@/app/admin/capture/page";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  SECURE_AUTH_HUB_LINKS,
  VAULT_HUB_LINKS,
} from "@/lib/admin/admin-hub-links";

const state = vi.hoisted(() => vi.fn());
vi.mock("@/components/application-state-provider", () => ({ useApplicationState: state }));
state.mockReturnValue({ ownerId: "owner", adminAccess: true, features: { capture: false } });

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/users",
}));

vi.mock("next-auth/react", () => ({
  signOut: vi.fn(),
}));

vi.mock("@tgoliveira/secure-auth/react", () => ({
  useUiPaths: () => ({
    adminPanel: "/admin",
    afterLogin: "/notes",
    login: "/login",
  }),
  Button: ({ children, ...props }: React.ComponentProps<"button">) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
  PageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <h3>{children}</h3>,
  CardDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

import { AdminNav } from "@/components/admin-nav";
import { AdminOverviewPage } from "@/components/admin-overview-page";

describe("AdminNav", () => {
  it("links secure-auth admin sections under AUTH_ADMIN_PATH", () => {
    render(<AdminNav vaultAdminBase="/admin/vault" />);

    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/admin/users");
    expect(screen.getByRole("link", { name: "Config" })).toHaveAttribute("href", "/admin/config");
  });

  it("omits retired mail controls", () => {
    render(<AdminNav vaultAdminBase="/admin/vault" />);
    expect(screen.queryByRole("link", { name: /Outpost|Email queue/ })).toBeNull();
  });

  it("links all Vault admin sections under VAULT_ADMIN_PATH", () => {
    render(<AdminNav vaultAdminBase="/admin/vault" />);

    expect(screen.getByRole("link", { name: "Vault" })).toHaveAttribute("href", "/admin/vault");

    for (const link of VAULT_HUB_LINKS) {
      if (link.key === "vault") continue;
      expect(screen.getByRole("link", { name: link.label })).toHaveAttribute(
        "href",
        `/admin/vault${link.suffix}`
      );
    }
  });
});

describe("AdminOverviewPage", () => {
  it("lists every admin hub link from the header menu", () => {
    render(
      <AdminOverviewPage vaultAdminBase="/admin/vault" />
    );

    const expectedHrefs = [
      ...SECURE_AUTH_HUB_LINKS.map((link) => `/admin${link.suffix}`),
      ...VAULT_HUB_LINKS.map((link) => `/admin/vault${link.suffix}`),
    ];

    const hrefs = new Set(
      screen.getAllByRole("link").map((element) => element.getAttribute("href"))
    );

    for (const href of expectedHrefs) {
      expect(hrefs.has(href)).toBe(true);
    }
    expect(hrefs.size).toBe(expectedHrefs.length);
  });
});

describe("personal Capture shortcut", () => {
  it.each([
    ["owner", true, true, 2],
    ["owner", true, false, 0],
    ["owner", false, true, 0],
    [null, true, true, 0],
  ] as const)("owner %s, admin %s and capture %s", (ownerId, adminAccess, capture, count) => {
    const snapshot = { ownerId, adminAccess, features: { capture } };
    state.mockReturnValueOnce(snapshot).mockReturnValueOnce(snapshot);
    render(<><AdminNav vaultAdminBase="/admin/vault" /><AdminOverviewPage vaultAdminBase="/admin/vault" /></>);
    const links = screen.queryAllByRole("link", { name: /^AI Capture/ });
    const guides = screen.queryAllByRole("link", { name: /^Set up AI Capture/ });
    expect(guides).toHaveLength(count);
    for (const link of guides) expect(link).toHaveAttribute("href", "/admin/capture");
    expect(links).toHaveLength(count);
    for (const link of links) expect(link).toHaveAttribute("href", "/capture");
  });
});

describe("Capture installation guide", () => {
  it("links to the pinned store listing and keeps review separate", () => {
    state.mockReturnValueOnce({ ownerId: "owner", adminAccess: true, features: { capture: true } });
    render(<CaptureGuide />);
    expect(screen.getByRole("link", { name: /Chrome Web Store/ })).toHaveAttribute(
      "href", "https://chromewebstore.google.com/detail/selahkeep-capture/jlmfhmbefoolahhkcmfmogdmiifmmafg"
    );
    expect(screen.getByRole("link", { name: "Open AI Capture" })).toHaveAttribute("href", "/capture");
    expect(screen.getByText(/codex mcp get selahkeep_capture/)).toBeInTheDocument();
    expect(screen.getByText("Receive response")).toBeInTheDocument();
  });

  it("omits the pairing shortcut when disabled", () => {
    state.mockReturnValueOnce({ ownerId: "owner", adminAccess: true, features: { capture: false } });
    render(<CaptureGuide />);
    expect(screen.getByRole("status")).toHaveTextContent("disabled");
    expect(screen.queryByText("Open AI Capture")).toBeNull();
  });

  it("hides the guide when admin access is lost", () => {
    state.mockReturnValueOnce({ ownerId: "owner", adminAccess: false, features: { capture: true } });
    expect(render(<CaptureGuide />).container).toBeEmptyDOMElement();
  });
});
