import { AlertTriangle, Archive, Download, RotateCcw, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/apiClient';

interface BackupEntry {
  name: string;
  size: number;
  modifiedAt: string;
}

interface CheckResult {
  valid: boolean;
  errors: string[];
  counts: Record<string, number>;
}

const inputClass =
  'w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2.5 font-mono text-sm text-white placeholder:text-[#5C5C5C] focus:border-[#D4AF37]/60 focus:outline-none';
const buttonClass =
  'inline-flex min-h-[44px] items-center gap-2 border px-4 font-mono text-[11px] uppercase tracking-[0.1em] transition disabled:cursor-not-allowed disabled:opacity-40';

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

/**
 * Owner-only data control. Every destructive action needs the current 6-digit code from the
 * owner's authenticator app and a typed confirmation. The server snapshots data before each change.
 */
export function OwnerDataPanel() {
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backups, setBackups] = useState<BackupEntry[]>([]);

  const [importData, setImportData] = useState<unknown>(null);
  const [importName, setImportName] = useState('');
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [importPhrase, setImportPhrase] = useState('');

  const [resetPhrase, setResetPhrase] = useState('');

  const codeReady = /^\d{6}$/.test(totp);

  const loadBackups = async () => {
    try {
      const res = await apiRequest<{ backups: BackupEntry[] }>('/api/owner/backups');
      setBackups(res.backups);
    } catch (err) {
      setError(messageOf(err));
    }
  };

  useEffect(() => {
    void loadBackups();
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const exportData = () =>
    run(async () => {
      const res = await apiRequest<unknown>('/api/owner/export', {
        method: 'POST',
        body: JSON.stringify({ totpCode: totp }),
      });
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ods-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setNotice('Export downloaded. This file contains password hashes and two-factor secrets. Store it encrypted and never share it.');
      void loadBackups();
    });

  const chooseImport = (file: File | undefined) => {
    if (!file) return;
    setCheck(null);
    setImportPhrase('');
    setImportName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { data?: unknown };
        setImportData(parsed.data ?? parsed);
        void run(async () => {
          const res = await apiRequest<CheckResult>('/api/owner/import/validate', {
            method: 'POST',
            body: JSON.stringify({ totpCode: totp, data: parsed.data ?? parsed }),
          });
          setCheck(res);
        });
      } catch {
        setError('That file is not valid JSON.');
        setImportData(null);
      }
    };
    reader.readAsText(file);
  };

  const applyImport = () =>
    run(async () => {
      await apiRequest('/api/owner/import/apply', {
        method: 'POST',
        body: JSON.stringify({ totpCode: totp, data: importData, confirm: importPhrase }),
      });
      setNotice('Import complete. You will be signed out; sign in again to continue.');
      window.setTimeout(() => window.location.reload(), 2000);
    });

  const createBackup = () =>
    run(async () => {
      await apiRequest('/api/owner/backups', { method: 'POST', body: JSON.stringify({ totpCode: totp }) });
      setNotice('Snapshot saved on the server.');
      await loadBackups();
    });

  const resetOperations = () =>
    run(async () => {
      const res = await apiRequest<{ removed: Record<string, number>; snapshot: string | null }>(
        '/api/owner/reset',
        { method: 'POST', body: JSON.stringify({ totpCode: totp, confirm: resetPhrase }) }
      );
      const cleared = Object.entries(res.removed)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => `${k} ${n}`)
        .join(', ');
      setResetPhrase('');
      setNotice(`Operations reset. ${cleared || 'Nothing needed clearing.'} A snapshot was saved first.`);
      await loadBackups();
    });

  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">Owner only</p>
        <h2 className="mt-1 font-display text-3xl text-white">Data control</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A3A3A3]">
          Export, restore, and reset your data. Each action asks for a fresh authenticator code, takes a snapshot first, and is recorded in the audit log.
        </p>
      </div>

      <div className="border border-[#D4AF37]/30 bg-[#121212] p-5">
        <label htmlFor="owner-totp" className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
          Current authenticator code
        </label>
        <input
          id="owner-totp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={totp}
          onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
          placeholder="6-digit code"
          className={`${inputClass} mt-2 max-w-[220px] tracking-[0.3em]`}
        />
        <p className="mt-2 text-xs text-[#5C5C5C]">Required for export, import, reset and manual snapshots.</p>
      </div>

      {error && (
        <div role="alert" className="border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="border border-[#D4AF37]/30 bg-[#1C1608] px-4 py-3 text-xs text-[#F5D76E]">
          {notice}
        </div>
      )}

      <section className="space-y-3">
        <h3 className="font-display text-xl text-white">Export</h3>
        <p className="text-sm text-[#A3A3A3]">Downloads a complete copy of your data as JSON. Sessions and sign-up codes are never included.</p>
        <button
          type="button"
          onClick={() => void exportData()}
          disabled={!codeReady || busy}
          className={`${buttonClass} border-[#D4AF37]/50 text-[#F5D76E] hover:bg-[#D4AF37]/10`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download export
        </button>
      </section>

      <section className="space-y-3 border-t border-[#2A2A2A] pt-8">
        <h3 className="font-display text-xl text-white">Import (replaces all data)</h3>
        <p className="text-sm text-[#A3A3A3]">
          Choose an export file. It is checked first, and nothing changes until you confirm. The file must include your owner account.
        </p>
        <label className={`${buttonClass} w-fit cursor-pointer border-white/20 text-slate-200 hover:border-[#D4AF37]`}>
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Choose export file
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              chooseImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {importName && <p className="text-xs text-[#A3A3A3]">Selected: {importName}</p>}
        {check && (
          <div className="space-y-3 border border-[#2A2A2A] bg-[#0A0A0A] p-4">
            {check.valid ? (
              <>
                <p className="text-xs text-emerald-300">File is valid.</p>
                <p className="font-mono text-[11px] text-[#A3A3A3]">
                  {Object.entries(check.counts).map(([k, n]) => `${k}: ${n}`).join(' · ')}
                </p>
                <label htmlFor="import-phrase" className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                  Type REPLACE ALL DATA to confirm
                </label>
                <input id="import-phrase" value={importPhrase} onChange={(e) => setImportPhrase(e.target.value)} className={inputClass} />
                <button
                  type="button"
                  onClick={() => void applyImport()}
                  disabled={!codeReady || importPhrase !== 'REPLACE ALL DATA' || busy}
                  className={`${buttonClass} border-rose-500/60 text-rose-200 hover:bg-rose-500/10`}
                >
                  Replace all data
                </button>
              </>
            ) : (
              <ul className="space-y-1 text-xs text-rose-300">
                {check.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-[#2A2A2A] pt-8">
        <h3 className="font-display text-xl text-white">Snapshots</h3>
        <p className="text-sm text-[#A3A3A3]">Every import and reset saves a snapshot first. You can also take one now.</p>
        <button type="button" onClick={() => void createBackup()} disabled={!codeReady || busy} className={`${buttonClass} border-white/20 text-slate-200 hover:border-[#D4AF37]`}>
          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
          Take snapshot now
        </button>
        {backups.length === 0 ? (
          <p className="text-xs text-[#5C5C5C]">No snapshots yet.</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto font-mono text-[11px] text-[#A3A3A3]">
            {backups.slice(0, 20).map((b) => (
              <li key={b.name} className="flex justify-between gap-4 border-b border-[#1F1F1F] py-1">
                <span className="truncate">{b.name}</span>
                <span className="shrink-0">{new Date(b.modifiedAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 border-t border-[#2A2A2A] pt-8">
        <h3 className="flex items-center gap-2 font-display text-xl text-white">
          <AlertTriangle className="h-5 w-5 text-rose-300" aria-hidden="true" />
          Reset operations
        </h3>
        <p className="text-sm leading-relaxed text-[#A3A3A3]">
          Clears orders, invoices, documents, inquiries, notifications, AI logs, and the customer files they point to. Users, services, website content and the audit history are kept. A snapshot is saved first.
        </p>
        <label htmlFor="reset-phrase" className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
          Type RESET OPERATIONS to confirm
        </label>
        <input id="reset-phrase" value={resetPhrase} onChange={(e) => setResetPhrase(e.target.value)} className={`${inputClass} max-w-sm`} />
        <button
          type="button"
          onClick={() => void resetOperations()}
          disabled={!codeReady || resetPhrase !== 'RESET OPERATIONS' || busy}
          className={`${buttonClass} border-rose-500/60 text-rose-200 hover:bg-rose-500/10`}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset operations
        </button>
      </section>
    </div>
  );
}
