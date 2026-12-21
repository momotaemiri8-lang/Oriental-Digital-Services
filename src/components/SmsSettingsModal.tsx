import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { normalizeBaseUrl } from '../services/apiConfig';
import { isValidHttpUrl } from '../utils/extract';

interface SmsSettingsModalProps {
  open: boolean;
  onClose: () => void;
  currentUrl: string;
  onSave: (url: string) => void;
}

export function SmsSettingsModal({
  open,
  onClose,
  currentUrl,
  onSave,
}: SmsSettingsModalProps) {
  const [urlInput, setUrlInput] = useState(currentUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(currentUrl);
      setTestResult(null);
    }
  }, [open, currentUrl]);

  if (!open) return null;

  const trimmed = normalizeBaseUrl(urlInput);

  const handleTest = async () => {
    const testTarget = trimmed ? `${trimmed}/` : '/api/health';
    if (trimmed && !isValidHttpUrl(trimmed)) {
      setTestResult({ ok: false, message: 'Enter a valid http:// or https:// base URL first.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(testTarget);
      if (!res.ok) {
        throw new Error(`Endpoint responded with HTTP ${res.status}.`);
      }
      const data = (await res.json()) as { status?: string; service?: string };
      const label = data.service || 'API endpoint';
      setTestResult({
        ok: true,
        message: `Connected: ${label}${data.status ? ` (${data.status})` : ''}.`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to reach that endpoint.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmed && !isValidHttpUrl(trimmed)) {
      setTestResult({
        ok: false,
        message: 'Enter a valid http:// or https:// Worker URL, or leave blank to use the built-in API.',
      });
      return;
    }
    onSave(trimmed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sms-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1623] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 id="sms-settings-title" className="text-lg font-semibold text-white">
              API backend
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Built-in server proxy active by default, or link your Cloudflare Worker URL
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close API settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5 p-6">
          <div>
            <label
              htmlFor="api-base-url"
              className="block text-sm font-medium text-slate-200"
            >
              Cloudflare Worker URL <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="api-base-url"
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setTestResult(null);
              }}
              placeholder="https://oriental-digital-services.yourdomain.workers.dev"
              className="mt-2 w-full rounded-xl border border-slate-700 bg-[#090d16] px-4 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <p className="mt-2 text-xs text-slate-400">
              Leave blank to use the built-in Oriental Digital Services server proxy (<span className="font-mono text-slate-300">/api/mail</span>, <span className="font-mono text-slate-300">/api/numbers</span>, <span className="font-mono text-slate-300">/api/sms</span>).
            </p>
          </div>

          <div className="rounded-xl bg-[#090d16] p-4">
            <p className="text-xs font-medium text-slate-300">Worker routes used</p>
            <div className="mt-2 space-y-1 font-mono text-xs text-slate-400">
              <p><span className="text-emerald-400">GET</span> / &nbsp;·&nbsp; health check</p>
              <p><span className="text-emerald-400">ANY</span> /mail/* &nbsp;·&nbsp; Mail.tm CORS proxy</p>
              <p><span className="text-emerald-400">GET</span> /numbers?country=US</p>
              <p><span className="text-emerald-400">GET</span> /sms?number=+12025550148</p>
            </div>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-xs ${
                testResult.ok
                  ? 'bg-emerald-500/10 text-emerald-300'
                  : 'bg-rose-500/10 text-rose-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {testing ? 'Testing...' : 'Test endpoint'}
            </button>
            <div className="flex items-center gap-2">
              {currentUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onSave('');
                    onClose();
                  }}
                  className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
                >
                  Use built-in
                </button>
              )}
              <button
                type="submit"
                className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                Save URL
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
