import type { CSSProperties } from 'react';
import { mediaMeta, mediaUrl, type MediaKey } from '../../assets/media';

interface OdsImageProps {
  /** A bundled or uploaded slot; resolves URL, alt and size from the media library. */
  mediaKey?: MediaKey;
  /** Explicit URL when no slot applies. */
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  /** Above-the-fold imagery: eager load and high fetch priority. */
  priority?: boolean;
  sizes?: string;
  className?: string;
  style?: CSSProperties;
}

export function OdsImage({
  mediaKey,
  src,
  alt,
  width,
  height,
  priority = false,
  sizes,
  className = '',
  style,
}: OdsImageProps) {
  const meta = mediaKey ? mediaMeta(mediaKey) : null;
  const finalSrc = mediaKey ? mediaUrl(mediaKey) : (src ?? '');
  return (
    <img
      src={finalSrc}
      alt={alt ?? meta?.alt ?? ''}
      width={width ?? meta?.width ?? undefined}
      height={height ?? meta?.height ?? undefined}
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      className={className}
      style={style}
    />
  );
}
