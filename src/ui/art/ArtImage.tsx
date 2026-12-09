import { useState } from 'react';
import type { IconName } from '../pixel/icons';
import { PixelIcon } from '../pixel/PixelIcon';
import { artUrl, isHiResFor, type ArtKind } from './art';

interface ArtImageProps {
  kind: ArtKind;
  id: string | null | undefined;
  /** Shown when no PNG exists for this id. */
  fallbackIcon: IconName;
  /** Rendered size in CSS pixels (square). */
  size: number;
  className?: string;
}

/** Pixel art from `src/assets/art`, or the built-in 16×16 icon when the file is not there yet. */
export function ArtImage({ kind, id, fallbackIcon, size, className }: ArtImageProps) {
  const url = artUrl(kind, id);
  const [smooth, setSmooth] = useState(false);
  if (url) {
    return (
      <img
        className={`art-img${smooth ? ' art-smooth' : ''}${className ? ` ${className}` : ''}`}
        onLoad={(e) => setSmooth(isHiResFor(e.currentTarget.naturalWidth, size))}
        src={url}
        alt=""
        width={size}
        height={size}
        draggable={false}
      />
    );
  }
  const scale = Math.max(1, Math.min(4, Math.floor(size / 16))) as 1 | 2 | 3 | 4;
  return <PixelIcon name={fallbackIcon} scale={scale} className={className} />;
}
