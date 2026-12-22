"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { createDemoSource, createLiveSource, parseDemoMode, type DemoMode } from "@/lib/factory/demo";
import { createPoller, documentVisibility } from "@/lib/factory/poller";
import { applyResult, initialStatus, type StatusState } from "@/lib/factory/status";
import { StatusBoard } from "./StatusBoard";

const CLOCK_TICK_MS = 10_000;

/** Polls the ticket source (GitHub, or sample data in demo mode) and keeps the latest state. */
export function useFactoryStatus(mode: DemoMode | null): { state: StatusState; now: number } {
  const [state, setState] = useState<StatusState>(initialStatus);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const source = mode ? createDemoSource(mode) : createLiveSource();
    const poller = createPoller({
      load: source.load,
      intervalMs: source.intervalMs,
      visibility: documentVisibility,
      onResult: (result) => {
        setState((previous) => applyResult(previous, result));
        setNow(result.at);
      },
    });
    poller.start();
    const clock = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => {
      poller.stop();
      clearInterval(clock);
      setState(initialStatus);
    };
  }, [mode]);

  return { state, now };
}

export function FactoryStatus() {
  const mode = parseDemoMode(useSearchParams().get("demo"));
  const { state, now } = useFactoryStatus(mode);
  return <StatusBoard state={state} now={now} demoMode={mode} />;
}
