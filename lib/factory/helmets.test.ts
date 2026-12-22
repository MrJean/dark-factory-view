import { describe, expect, it } from "vitest";
import { HELMET_PALETTE, helmetColours, preferredSlot } from "./helmets";

/** Two different names that hash to the same palette slot. */
function collidingPair(): [string, string] {
  const seen = new Map<number, string>();
  for (let i = 0; ; i += 1) {
    const name = `project-${i}`;
    const slot = preferredSlot(name);
    const other = seen.get(slot);
    if (other !== undefined) return [other, name];
    seen.set(slot, name);
  }
}

describe("helmetColours", () => {
  it("is stable: the same names always get the same colours, in any order", () => {
    const names = ["dark-factory-view", "dark-factory-playground", "dark-factory-docs"];
    const first = helmetColours(names);
    const again = helmetColours([...names].reverse());
    expect([...again.entries()].sort()).toEqual([...first.entries()].sort());
  });

  it("uses the hashed palette colour when nothing collides", () => {
    const colours = helmetColours(["dark-factory-view"]);
    expect(colours.get("dark-factory-view")).toBe(HELMET_PALETTE[preferredSlot("dark-factory-view")]);
  });

  it("gives colliding projects different colours; the name sorting first keeps its colour", () => {
    const [a, b] = collidingPair();
    const colours = helmetColours([b, a]);
    const [first, second] = [a, b].sort();
    expect(colours.get(first)).toBe(HELMET_PALETTE[preferredSlot(first)]);
    expect(colours.get(second)).not.toBe(colours.get(first));
  });

  it("stays distinct with more projects than palette colours", () => {
    const names = Array.from({ length: HELMET_PALETTE.length * 2 + 3 }, (_, i) => `repo-${i}`);
    const colours = helmetColours(names);
    expect(colours.size).toBe(names.length);
    expect(new Set(colours.values()).size).toBe(names.length);
  });

  it("ignores duplicate names", () => {
    expect(helmetColours(["a", "a", "b"]).size).toBe(2);
  });
});
