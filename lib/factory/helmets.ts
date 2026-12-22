/**
 * Helmet colours per project. A project's colour comes from a hash of its repo name, so it is
 * the same on every visit. When two visible projects would share a colour, the one whose name
 * sorts first keeps it and the other gets the next free colour.
 */

/** Distinct, saturated colours that read well on the dark scene background. */
export const HELMET_PALETTE: readonly string[] = [
  "#f2c230", // yellow
  "#e8553e", // red
  "#3fa7f0", // blue
  "#5cc75a", // green
  "#f08a2c", // orange
  "#b46bf0", // purple
  "#f06bb4", // pink
  "#3fd6c8", // teal
  "#c8e04a", // lime
  "#ffffff", // white
  "#8c6a4a", // brown
  "#7a86ff", // indigo
];

/** FNV-1a: a small, stable string hash. */
export function hashName(name: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** The palette slot a project gets when nothing else claims it. */
export function preferredSlot(project: string): number {
  return hashName(project) % HELMET_PALETTE.length;
}

/** Colour for slot `index`; past the palette, evenly spread hues that never repeat. */
function slotColour(index: number): string {
  if (index < HELMET_PALETTE.length) return HELMET_PALETTE[index];
  const hue = Math.round(((index - HELMET_PALETTE.length) * 137.508 + 20) % 360);
  return `hsl(${hue} 75% 60%)`;
}

/** A distinct helmet colour for every project, keyed by repo name. */
export function helmetColours(projects: Iterable<string>): Map<string, string> {
  const names = [...new Set(projects)].sort();
  const taken = new Set<number>();
  const slots = new Map<string, number>();

  // First pass: everyone whose hashed slot is free keeps it (earlier names win ties).
  for (const name of names) {
    const slot = preferredSlot(name);
    if (!taken.has(slot)) {
      taken.add(slot);
      slots.set(name, slot);
    }
  }
  // Second pass: the rest take the next free palette slot after their hashed one, and
  // generated colours once the palette is used up.
  const size = HELMET_PALETTE.length;
  for (const name of names) {
    if (slots.has(name)) continue;
    const start = preferredSlot(name);
    let slot = -1;
    for (let step = 1; step < size && slot === -1; step += 1) {
      const candidate = (start + step) % size;
      if (!taken.has(candidate)) slot = candidate;
    }
    if (slot === -1) {
      slot = size;
      while (taken.has(slot)) slot += 1;
    }
    taken.add(slot);
    slots.set(name, slot);
  }

  return new Map(names.map((name) => [name, slotColour(slots.get(name) as number)]));
}
