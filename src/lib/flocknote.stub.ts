/**
 * Stand-in for the optional Flocknote sync integration, which is kept out of
 * this repository. `@/lib/flocknote` resolves to the real module when it is
 * present and falls back to this file otherwise (see `paths` in tsconfig.json),
 * so the app builds and runs either way — without it, registrations come in
 * through CSV import or the Zapier webhook instead.
 */
export async function maybeAutoSync(): Promise<void> {
  // No integration installed — nothing to sync.
}
