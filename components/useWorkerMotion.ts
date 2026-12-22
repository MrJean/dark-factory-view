"use client";

import { useEffect, useState } from "react";
import { initialMotion, pruneMotion, settleMotion, updateMotion, type Motion } from "@/lib/factory/walk";
import type { Ticket } from "@/lib/factory/types";

function clock(): number {
  return performance.now();
}

function tabHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/**
 * Keeps track of which workers are walking or fading out, and re-renders every animation frame
 * while anything moves. Returns the motion for the given tickets and the current time.
 */
export function useWorkerMotion(tickets: readonly Ticket[]): { motion: Motion; now: number } {
  const [motion, setMotion] = useState(() => initialMotion(tickets));
  const [now, setNow] = useState(clock);

  // Work out the walks while rendering, so a moved worker never flashes in its new room first.
  let current = motion;
  if (motion.tickets !== tickets) {
    const at = clock();
    current = updateMotion(motion, tickets, at, { animate: !tabHidden() && !prefersReducedMotion() });
    setMotion(current);
    setNow(at);
  }

  const moving = current.walks.size > 0 || current.leaving.size > 0;
  useEffect(() => {
    if (!moving || typeof requestAnimationFrame !== "function") return;
    let frame = requestAnimationFrame(function tick() {
      const at = clock();
      setNow(at);
      setMotion((latest) => pruneMotion(latest, at));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [moving]);

  // After the tab was hidden, workers appear directly in their current rooms.
  useEffect(() => {
    const onChange = () => setMotion((latest) => settleMotion(latest, { snapNext: true }));
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return { motion: current, now };
}
