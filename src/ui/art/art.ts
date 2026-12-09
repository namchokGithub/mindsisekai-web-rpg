/**
 * Optional art loaded from `src/assets/art/<kind>/<id>.webp` or `.png` (see the README there).
 * Vite resolves the glob at build time, so a missing file simply has no URL and callers fall back.
 */
export type ArtKind = 'backgrounds' | 'actors' | 'cards' | 'icons';

const files = import.meta.glob('../../assets/art/*/*.{png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const byKey = new Map<string, string>();
for (const [path, url] of Object.entries(files)) {
  const match = /art\/([^/]+)\/([^/]+)\.(?:png|webp)$/.exec(path);
  if (match) byKey.set(`${match[1]}/${match[2]}`, url);
}

export function artUrl(kind: ArtKind, id: string | null | undefined): string | null {
  if (!id) return null;
  return byKey.get(`${kind}/${id}`) ?? null;
}

/** Art drawn larger than ~2× its display size is smoothed when scaled; small pixel art stays crisp. */
export function isHiResFor(naturalWidth: number, displayWidth: number): boolean {
  return naturalWidth > displayWidth * 2;
}

/**
 * Player actor art for an origin and class. Most specific file wins:
 * `<origin>_<class>`, `hero_<class>`, `<origin>`, then the shared `hero`
 * (`unclassified` uses the plain outfit, so it skips the class steps).
 */
export function playerArtId(originId: string, classId: string): string | null {
  const ids =
    classId === 'unclassified'
      ? [originId, 'hero']
      : [`${originId}_${classId}`, `hero_${classId}`, originId, 'hero'];
  return ids.find((id) => artUrl('actors', id) !== null) ?? null;
}
