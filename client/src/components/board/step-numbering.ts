import type { Phase } from "@shared/schema";

// Steps keep their default numbered names ("Step 1", "Step 2", or a bare "3")
// in sync with their position after a move. Numbers count within the phase,
// matching how "Add step" names new steps. Any other name, including one the
// user has edited to drop the number, is left alone.

const NUMBERED_NAME = /^(step\s+)?(\d+)$/i;

// The name a numbered step should have at `position` (0-based), or null if
// the name isn't a numbered default
export function renumberedName(name: string | undefined, position: number): string | null {
  const match = name?.trim().match(NUMBERED_NAME);
  if (!match) return null;
  const prefix = match[1] ?? "";
  return `${prefix}${position + 1}`;
}

// Renumbers the numbered steps in the given phases, in place
export function renumberSteps(phases: Phase[], phaseIndexes: number[]): void {
  for (const phaseIndex of Array.from(new Set(phaseIndexes))) {
    phases[phaseIndex]?.columns.forEach((column, position) => {
      const next = renumberedName(column.name, position);
      if (next !== null && next !== column.name) column.name = next;
    });
  }
}
