import { ICONS, paletteOf, type IconName } from './icons';

interface Rect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

const cache = new Map<IconName, Rect[]>();

/** Merges horizontal runs of one colour into a single rect (≈5× fewer SVG nodes). */
function rectsFor(name: IconName): Rect[] {
  const hit = cache.get(name);
  if (hit) return hit;
  const palette = paletteOf(name);
  const rects: Rect[] = [];
  ICONS[name].forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      let end = x + 1;
      while (end < row.length && row[end] === ch) end += 1;
      const fill = palette[ch];
      if (ch !== '.' && fill) rects.push({ x, y, w: end - x, fill });
      x = end;
    }
  });
  cache.set(name, rects);
  return rects;
}

interface PixelIconProps {
  name: IconName;
  /** Pixel scale: 2 → 32px, 4 → 64px. Integer scales keep pixels square. */
  scale?: 1 | 2 | 3 | 4;
  /** When set the icon is announced; by default it is decorative (text sits next to it). */
  label?: string;
  className?: string;
}

export function PixelIcon({ name, scale = 2, label, className }: PixelIconProps) {
  const size = 16 * scale;
  return (
    <svg
      className={`pixel-icon${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, focusable: false })}
    >
      {rectsFor(name).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}
