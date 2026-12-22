"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { DEMO_MODES, type DemoMode } from "@/lib/factory/demo";

/** The page address for a demo mode, or for the live factory when `mode` is null. */
export function demoHref(mode: DemoMode | null) {
  return mode ? { pathname: "/", query: { demo: mode } } : { pathname: "/" };
}

/**
 * A link to a demo mode (or back to live). It is a normal link, so it can be shared or opened in a
 * new tab. A plain click changes the address with the History API, which Next.js picks up in
 * `useSearchParams`, so the page switches data without remounting and keeps the current view.
 */
export function DemoLink({
  mode,
  onChoose,
  className,
  children,
  ...rest
}: {
  mode: DemoMode | null;
  onChoose?: () => void;
  className?: string;
  children: ReactNode;
  "aria-current"?: "true";
}) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Let the browser handle new-tab / new-window clicks.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.pushState(null, "", event.currentTarget.href);
    onChoose?.();
  };
  return (
    <Link href={demoHref(mode)} onClick={handleClick} className={className} {...rest}>
      {children}
    </Link>
  );
}

const LIVE_OPTION = { id: null, name: "Live factory", description: "The real tickets" } as const;

/** The "Demo states" button and its panel listing Live factory and every demo mode. */
export function DemoMenu({ active }: { active: DemoMode | null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: Event) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const choose = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <div ref={rootRef} className="relative" data-demo-menu>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="cursor-pointer rounded-md border border-edge bg-panel px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        Demo states
      </button>
      {open && (
        <nav
          id={panelId}
          aria-label="Demo states"
          className="absolute top-full right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-edge bg-panel p-2 shadow-lg"
          data-demo-panel
        >
          <ul className="flex flex-col gap-1">
            {[LIVE_OPTION, ...DEMO_MODES].map((option) => {
              const current = option.id === active;
              return (
                <li key={option.id ?? "live"}>
                  <DemoLink
                    mode={option.id}
                    onChoose={choose}
                    aria-current={current ? "true" : undefined}
                    className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
                      current ? "bg-raised" : ""
                    }`}
                  >
                    <span aria-hidden="true" className="w-4 shrink-0 font-bold text-accent" data-check>
                      {current ? "✓" : ""}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold text-ink" data-option-name>
                        {option.name}
                      </span>
                      <span className="text-xs text-muted">{option.description}</span>
                    </span>
                  </DemoLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
