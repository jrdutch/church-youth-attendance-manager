// Canonical grade → ministry-group mapping. Client-safe (no DB import) so the
// student forms and the server can share one source of truth.
//
//   K            → Kindergarten
//   1..6         → "Nth Grade"
//   7, 8         → "7th & 8th Grades"
//   9, 10, 11, 12 → "Youth Group" (high-schoolers are one combined ministry group)

export function gradeGroupName(grade?: string | null): string | null {
  if (!grade) return null;
  const g = String(grade).trim();
  if (g === 'K') return 'Kindergarten';
  if (['1', '2', '3', '4', '5', '6'].includes(g)) {
    const suffix = g === '1' ? 'st' : g === '2' ? 'nd' : g === '3' ? 'rd' : 'th';
    return `${g}${suffix} Grade`;
  }
  if (['7', '8'].includes(g)) return '7th & 8th Grades';
  if (['9', '10', '11', '12'].includes(g)) return 'Youth Group';
  return null;
}

/** Resolve a grade to a group id given a loaded list of groups (client-side). */
export function matchGradeGroupId(
  grade: string | undefined | null,
  groups: { id: number; name: string }[]
): number | undefined {
  const name = gradeGroupName(grade);
  if (!name) return undefined;
  const g = groups.find(x => x.name.toLowerCase() === name.toLowerCase());
  return g?.id;
}
