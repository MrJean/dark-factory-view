import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_MODES } from "@/lib/factory/demo";
import { DemoMenu } from "./DemoMenu";

function openPanel() {
  fireEvent.click(screen.getByRole("button", { name: "Demo states" }));
  return screen.getByRole("navigation", { name: "Demo states" });
}

beforeEach(() => window.history.replaceState(null, "", "/"));
afterEach(cleanup);

describe("DemoMenu", () => {
  it("is closed by default and opens when the button is clicked", () => {
    render(<DemoMenu active={null} />);
    const button = screen.getByRole("button", { name: "Demo states" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("navigation", { name: "Demo states" })).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();

    openPanel();
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("lists Live factory and then every demo mode in DEMO_MODES, each with its description and link", () => {
    render(<DemoMenu active={null} />);
    const links = within(openPanel()).getAllByRole("link");
    expect(links).toHaveLength(DEMO_MODES.length + 1);

    expect(links[0].textContent).toContain("Live factory");
    expect(links[0].getAttribute("href")).toBe("/");
    DEMO_MODES.forEach((mode, i) => {
      const link = links[i + 1];
      expect(link.querySelector("[data-option-name]")?.textContent).toBe(mode.name);
      expect(link.textContent).toContain(mode.description);
      expect(link.getAttribute("href")).toBe(`/?demo=${mode.id}`);
    });
  });

  it("lists the modes in the order from the ticket", () => {
    render(<DemoMenu active={null} />);
    const names = [...openPanel().querySelectorAll("[data-option-name]")].map((e) => e.textContent);
    expect(names).toEqual(["Live factory", "Idle", "Busy", "Stuck", "Moving", "Crowded", "Stale", "Error"]);
  });

  it.each([
    [null, "Live factory"],
    ["stuck", "Stuck"],
  ] as const)("marks the active option (%s) with aria-current and a check mark", (active, name) => {
    render(<DemoMenu active={active} />);
    const panel = openPanel();
    const current = panel.querySelectorAll('[aria-current="true"]');
    expect(current).toHaveLength(1);
    expect(current[0].querySelector("[data-option-name]")?.textContent).toBe(name);
    expect(current[0].querySelector("[data-check]")?.textContent).toBe("✓");
    const others = [...panel.querySelectorAll("a")].filter((a) => a !== current[0]);
    for (const other of others) expect(other.querySelector("[data-check]")?.textContent).toBe("");
  });

  it("choosing a mode puts ?demo=<mode> in the address, closes the panel and focuses the button", () => {
    render(<DemoMenu active={null} />);
    fireEvent.click(within(openPanel()).getByRole("link", { name: /^Busy/ }));
    expect(window.location.search).toBe("?demo=busy");
    expect(screen.queryByRole("navigation", { name: "Demo states" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Demo states" }));
  });

  it("choosing Live factory removes ?demo= from the address", () => {
    window.history.replaceState(null, "", "/?demo=idle");
    render(<DemoMenu active="idle" />);
    fireEvent.click(within(openPanel()).getByRole("link", { name: /^Live factory/ }));
    expect(window.location.search).toBe("");
  });

  it("leaves modified clicks (new tab) to the browser", () => {
    render(<DemoMenu active={null} />);
    const link = within(openPanel()).getByRole("link", { name: /^Busy/ });
    const notPrevented = fireEvent.click(link, { ctrlKey: true });
    expect(notPrevented).toBe(true);
    expect(window.location.search).toBe("");
  });

  it("Escape closes the panel and returns focus to the button", () => {
    render(<DemoMenu active={null} />);
    const link = within(openPanel()).getByRole("link", { name: /^Idle/ });
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Demo states" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Demo states" }));
  });

  it("closes when clicking outside the panel, but not when clicking inside it", () => {
    render(
      <div>
        <p>Outside</p>
        <DemoMenu active={null} />
      </div>,
    );
    const panel = openPanel();
    fireEvent.pointerDown(panel);
    expect(screen.getByRole("navigation", { name: "Demo states" })).toBeTruthy();
    fireEvent.pointerDown(screen.getByText("Outside"));
    expect(screen.queryByRole("navigation", { name: "Demo states" })).toBeNull();
  });

  it("keeps the panel within a phone-width screen", () => {
    render(<DemoMenu active={null} />);
    expect(openPanel().className).toMatch(/max-w-\[calc\(100vw-2rem\)\]/);
  });
});
