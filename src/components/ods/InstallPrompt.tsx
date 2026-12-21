import { Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isStandalone } from '../../utils/device';

const DISMISS_KEY = 'ods.installDismissed.v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Shows an "Install app" pill only when the browser offers it; never on iOS Safari (no event). */
export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isStandalone()) return;
    const onBefore = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setDeferred(null);
    window.addEventListener('beforeinstallprompt', onBefore);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBefore);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!deferred || dismissed) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage quota
    }
    setDismissed(true);
  };

  return (
    <div
      role="region"
      aria-label="Install Oriental Digital Services"
      className="no-print fixed bottom-4 left-4 z-40 flex items-center gap-2 border border-[#D4AF37]/40 bg-[#121212] py-2 pl-3 pr-2 shadow-xl"
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))', left: 'calc(1rem + env(safe-area-inset-left, 0px))' }}
    >
      <button
        type="button"
        onClick={async () => {
          await deferred.prompt();
          await deferred.userChoice;
          setDeferred(null);
        }}
        className="inline-flex min-h-[44px] items-center gap-2 px-2 font-mono text-[11px] uppercase tracking-[0.1em] text-white hover:text-[#FACC15]"
      >
        <Download className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
        Install app
      </button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install prompt"
        className="inline-flex h-11 w-11 items-center justify-center text-[#A3A3A3] hover:text-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
