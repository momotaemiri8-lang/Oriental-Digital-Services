import type { ClipboardEvent, DragEvent, KeyboardEvent } from 'react';

/**
 * Spread onto a <label> wrapping a hidden file input. Adds drag-and-drop, paste
 * (when focused), and Enter/Space to open the picker. Only MIME types in `accept`
 * are kept; anything else is ignored.
 */
export function filesDropProps(onFiles: (files: File[]) => void, accept: string, disabled = false) {
  const allowed = accept.split(',').map((s) => s.trim());
  const keep = (list?: FileList | null) => Array.from(list ?? []).filter((f) => allowed.includes(f.type));
  return {
    tabIndex: disabled ? -1 : 0,
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!disabled) e.preventDefault();
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      if (disabled) return;
      const files = keep(e.dataTransfer?.files);
      if (files.length) onFiles(files);
    },
    onPaste: (e: ClipboardEvent<HTMLElement>) => {
      if (disabled) return;
      const files = keep(e.clipboardData?.files);
      if (files.length) {
        e.preventDefault();
        onFiles(files);
      }
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        e.currentTarget.querySelector<HTMLInputElement>('input[type="file"]')?.click();
      }
    },
  };
}

/** Single-file variant used by the Photo and Document centres. */
export function fileDropProps(onFile: (file: File) => void, accept: string, disabled = false) {
  return filesDropProps((files) => onFile(files[0]), accept, disabled);
}
