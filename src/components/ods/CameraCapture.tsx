import { Camera, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface CameraCaptureProps {
  onFile: (file: File) => void;
  disabled?: boolean;
}

/**
 * Live rear-camera capture. The camera only starts after an explicit tap, and every
 * track is released on capture, cancel, Escape, or unmount. Hidden when the browser
 * has no camera API or the page is not a secure context; the file picker still works.
 */
export function CameraCapture({ onFile, disabled = false }: CameraCaptureProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    window.isSecureContext;

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => () => stop(), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const start = async () => {
    setError(null);
    setOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setError('Camera unavailable or permission denied. You can still choose a photo from your device.');
      stop();
    }
  };

  function close() {
    stop();
    setOpen(false);
  }

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not capture the frame. Please try again.');
          return;
        }
        onFile(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        close();
      },
      'image/jpeg',
      0.92
    );
  };

  if (!supported) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => void start()}
        disabled={disabled}
        className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-slate-200 transition hover:border-[#D4AF37] hover:text-white disabled:opacity-50"
      >
        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        Use camera
      </button>
      {error && !open && (
        <p role="alert" className="mt-2 text-xs text-[#F5D76E]">
          {error}
        </p>
      )}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Camera capture"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4"
        >
          <div className="w-full max-w-lg border border-[#D4AF37]/40 bg-[#121212] p-4">
            <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full bg-black object-cover" />
            {error && (
              <p role="alert" className="mt-3 text-xs text-[#F5D76E]">
                {error}
              </p>
            )}
            <div className="mt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={close}
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 px-4 font-mono text-[11px] uppercase tracking-[0.1em] text-slate-200 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
              <button
                type="button"
                onClick={capture}
                disabled={Boolean(error)}
                className="min-h-[44px] bg-[#FACC15] px-5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A] hover:bg-[#FDE047] disabled:opacity-50"
              >
                Capture
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
