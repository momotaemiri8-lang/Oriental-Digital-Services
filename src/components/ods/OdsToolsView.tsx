import { Check, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { getSavedApiBaseUrl, saveApiBaseUrl } from '../../services/apiConfig';
import type { ActiveTab, MailAccount } from '../../types';
import { EmailWorkspace } from '../EmailWorkspace';
import { HistoryDrawer } from '../HistoryDrawer';
import { SmsSettingsModal } from '../SmsSettingsModal';
import { SmsWorkspace } from '../SmsWorkspace';

const STORAGE_ACTIVE_MAIL = 'ods.activeMail.v1';
const STORAGE_MAIL_HISTORY = 'ods.mailHistory.v1';
// Pre-rename keys: read once as a fallback so existing browser history isn't lost.
const LEGACY_ACTIVE_MAIL = 'verifybox.activeMail.v1';
const LEGACY_MAIL_HISTORY = 'verifybox.mailHistory.v1';
const MAX_HISTORY = 12;

function loadJson<T>(key: string, fallback: T, legacyKey?: string): T {
  try {
    const raw = localStorage.getItem(key) ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function OdsToolsView() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('email');
  const [activeAccount, setActiveAccount] = useState<MailAccount | null>(() =>
    loadJson<MailAccount | null>(STORAGE_ACTIVE_MAIL, null, LEGACY_ACTIVE_MAIL)
  );
  const [history, setHistory] = useState<MailAccount[]>(() =>
    loadJson<MailAccount[]>(STORAGE_MAIL_HISTORY, [], LEGACY_MAIL_HISTORY)
  );
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(() => getSavedApiBaseUrl());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createTrigger, setCreateTrigger] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2200);
  }, []);

  const handleAccountChange = useCallback((account: MailAccount) => {
    setActiveAccount(account);
    try {
      localStorage.setItem(STORAGE_ACTIVE_MAIL, JSON.stringify(account));
    } catch {
      // ignore
    }
    setHistory((prev) => {
      const next = [account, ...prev.filter((i) => i.address !== account.address)].slice(0, MAX_HISTORY);
      try {
        localStorage.setItem(STORAGE_MAIL_HISTORY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handlePurgeLocal = () => {
    try {
      localStorage.removeItem(STORAGE_ACTIVE_MAIL);
      localStorage.removeItem(STORAGE_MAIL_HISTORY);
      localStorage.removeItem(LEGACY_ACTIVE_MAIL);
      localStorage.removeItem(LEGACY_MAIL_HISTORY);
    } catch {
      // ignore
    }
    setActiveAccount(null);
    setHistory([]);
    notify('Local Oriental Digital Services utility history cleared');
  };

  return (
    <div className="bg-[#0A0A0A] py-14 text-white">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-6 border-b border-white/15 pb-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">
              Digital Utility Tools
            </p>
            <h1 className="mt-2 font-display text-4xl font-normal text-white">
              Oriental <span className="italic text-[#FACC15]">Digital Services</span>
            </h1>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#A3A3A3]">
              Temporary mailbox history is kept locally in this browser only, separate from your Oriental Digital Services account.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex border border-white/20">
              <button
                type="button"
                onClick={() => setActiveTab('email')}
                className={`px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] transition ${
                  activeTab === 'email'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Temp Email
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sms')}
                className={`px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] transition ${
                  activeTab === 'sms'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Temp SMS
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                activeTab === 'email' ? setCreateTrigger((n) => n + 1) : setSettingsOpen(true)
              }
              className="border border-white bg-[#0A0A0A] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-white transition hover:bg-transparent hover:text-white"
            >
              {activeTab === 'email' ? 'New inbox' : 'API backend'}
            </button>
            <button
              type="button"
              onClick={handlePurgeLocal}
              title="Clear local Oriental Digital Services browser history"
              aria-label="Purge local utility data"
              className="inline-flex items-center gap-1.5 border border-white/20 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-slate-300 transition hover:border-rose-400 hover:text-rose-300"
            >
              <Trash2 className="h-3 w-3" />
              Purge local
            </button>
          </div>
        </div>

        {activeTab === 'email' ? (
          <EmailWorkspace
            activeAccount={activeAccount}
            onAccountChange={handleAccountChange}
            historyCount={history.length}
            onOpenHistory={() => setHistoryOpen(true)}
            onNotify={notify}
            createTrigger={createTrigger}
          />
        ) : (
          <SmsWorkspace
            apiBaseUrl={apiBaseUrl}
            onOpenSettings={() => setSettingsOpen(true)}
            onNotify={notify}
          />
        )}

        <HistoryDrawer
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          history={history}
          activeAddress={activeAccount?.address ?? null}
          onSelect={handleAccountChange}
          onRemove={(addr) => {
            const next = history.filter((i) => i.address !== addr);
            setHistory(next);
            try {
              localStorage.setItem(STORAGE_MAIL_HISTORY, JSON.stringify(next));
            } catch {
              // ignore
            }
          }}
          onClearAll={() => {
            const next = activeAccount ? [activeAccount] : [];
            setHistory(next);
            try {
              localStorage.setItem(STORAGE_MAIL_HISTORY, JSON.stringify(next));
            } catch {
              // ignore
            }
          }}
        />

        <SmsSettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          currentUrl={apiBaseUrl}
          onSave={(url) => {
            setApiBaseUrl(saveApiBaseUrl(url));
            notify('API backend updated');
          }}
        />

        {notice && (
          <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 border border-white/20 bg-[#FACC15] px-4 py-2.5 text-xs text-[#0A0A0A] shadow-xl">
            <Check className="h-3.5 w-3.5 text-[#0A0A0A]" />
            {notice}
          </div>
        )}
      </div>
    </div>
  );
}
