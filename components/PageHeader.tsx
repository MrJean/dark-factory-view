import type { ReactNode } from "react";

/** The compact page header: title, last update time and (once tickets are loaded) the view button. */
export function PageHeader({ updated, action }: { updated: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-edge pb-3">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Dark factory status</h1>
      <p aria-live="polite" className="text-sm text-muted" data-last-updated>
        {updated}
      </p>
      {action && <div className="ml-auto">{action}</div>}
    </header>
  );
}
