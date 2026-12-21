import { ArrowLeft } from 'lucide-react';
import type { AppRoute } from '../../types';

export function NotFoundView({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <div className="mx-auto flex min-h-[68vh] max-w-xl flex-col items-center justify-center px-5 py-20 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#A3A3A3]">
        Index Error — 404
      </p>
      <h1 className="mt-4 font-display text-6xl font-normal italic text-white">
        Page not found.
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
        That address may have moved or no longer exists. Return to the studio homepage or browse the published services index.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 border border-[#FACC15] bg-[#FACC15] px-6 py-3 text-sm font-semibold text-[#0A0A0A] rounded-full transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </button>
        <button
          type="button"
          onClick={() => onNavigate('services')}
          className="border border-[#3A3A3A] bg-[#121212] px-6 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white transition hover:border-[#D4AF37]/60"
        >
          Services Index
        </button>
      </div>
    </div>
  );
}
