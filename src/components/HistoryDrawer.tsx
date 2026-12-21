import { Check, Copy, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { MailAccount } from '../types';
import { copyToClipboard, formatTimestamp } from '../utils/extract';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  history: MailAccount[];
  activeAddress: string | null;
  onSelect: (account: MailAccount) => void;
  onRemove: (address: string) => void;
  onClearAll: () => void;
}

export function HistoryDrawer({
  open,
  onClose,
  history,
  activeAddress,
  onSelect,
  onRemove,
  onClearAll,
}: HistoryDrawerProps) {
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  if (!open) return null;

  const handleCopy = async (address: string) => {
    const ok = await copyToClipboard(address);
    if (ok) {
      setCopiedAddr(address);
      setTimeout(() => setCopiedAddr((curr) => (curr === address ? null : curr)), 1500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1623] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="history-modal-title" className="text-lg font-semibold text-white">
              Saved addresses
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Stored locally in this browser · Click any address to reopen its inbox
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close saved addresses"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-800/70">
          {history.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-400">
              No previously generated email addresses saved yet.
            </div>
          ) : (
            history.map((item) => {
              const isActive = item.address === activeAddress;
              const isCopied = copiedAddr === item.address;
              return (
                <div
                  key={item.address}
                  className={`flex items-center justify-between gap-3 px-6 py-3.5 transition ${
                    isActive ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p
                      className={`truncate font-mono text-sm ${
                        isActive ? 'font-semibold text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {item.address}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                      Created {formatTimestamp(item.createdAt)}
                      {isActive ? ' · Current inbox' : ''}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(item.address)}
                      className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
                      aria-label={`Copy ${item.address}`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onRemove(item.address)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                        aria-label={`Remove ${item.address}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 px-6 py-3.5">
          <span className="text-xs text-slate-400 tabular-nums">
            {history.length} saved {history.length === 1 ? 'address' : 'addresses'}
          </span>
          <div className="flex items-center gap-2">
            {history.length > 1 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-rose-400 transition hover:bg-rose-500/10 whitespace-nowrap shrink-0"
              >
                Clear inactive
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
