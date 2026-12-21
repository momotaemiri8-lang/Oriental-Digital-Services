import {
  Check,
  Copy,
  Link2,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { COUNTRIES } from '../data/countries';
import { getApiEndpoints } from '../services/apiConfig';
import type { CountryOption, SmsMessage } from '../types';
import { copyToClipboard, extractOtp } from '../utils/extract';
import { CountryFlag } from './CountryFlag';

const POLL_INTERVAL_SECONDS = 8;

interface SmsWorkspaceProps {
  apiBaseUrl: string;
  onOpenSettings: () => void;
  onNotify: (message: string) => void;
}

export function SmsWorkspace({
  apiBaseUrl,
  onOpenSettings,
  onNotify,
}: SmsWorkspaceProps) {
  const endpoints = useMemo(() => getApiEndpoints(apiBaseUrl), [apiBaseUrl]);
  const [selectedCountry, setSelectedCountry] = useState<CountryOption>(COUNTRIES[0]);
  const [numbers, setNumbers] = useState<string[]>(COUNTRIES[0].numbers);
  const [activeNumber, setActiveNumber] = useState<string>(COUNTRIES[0].numbers[0]);
  const [loadingNumbers, setLoadingNumbers] = useState(false);

  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isPreviewPayload, setIsPreviewPayload] = useState(!endpoints.isExternal);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(POLL_INTERVAL_SECONDS);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const markCopied = useCallback(
    (key: string, label: string) => {
      setCopiedKey(key);
      onNotify(label);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    },
    [onNotify]
  );

  // Fetch numbers for selected country from /numbers?country=XX
  useEffect(() => {
    let cancelled = false;
    setLoadingNumbers(true);

    fetch(`${endpoints.numbers}?country=${encodeURIComponent(selectedCountry.code)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { numbers?: string[] };
      })
      .then((data) => {
        if (cancelled) return;
        const list =
          Array.isArray(data.numbers) && data.numbers.length > 0
            ? data.numbers
            : selectedCountry.numbers;
        setNumbers(list);
        setActiveNumber((curr) => (list.includes(curr) ? curr : list[0]));
      })
      .catch(() => {
        if (cancelled) return;
        setNumbers(selectedCountry.numbers);
        setActiveNumber((curr) =>
          selectedCountry.numbers.includes(curr) ? curr : selectedCountry.numbers[0]
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingNumbers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [endpoints.numbers, selectedCountry]);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!activeNumber) return;
      if (!silent) setLoadingMessages(true);
      setError(null);
      try {
        const res = await fetch(
          `${endpoints.sms}?number=${encodeURIComponent(activeNumber)}`
        );
        if (!res.ok) {
          throw new Error(`SMS endpoint returned HTTP ${res.status}.`);
        }
        const payload = (await res.json()) as
          | unknown[]
          | { messages?: unknown[]; mode?: string };
        const rawList: unknown[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.messages)
          ? payload.messages
          : [];

        const modeIsPreview =
          !Array.isArray(payload) && payload?.mode === 'preview';

        const normalized: SmsMessage[] = rawList.map((item, index) => {
          const rec = (item ?? {}) as Record<string, unknown>;
          return {
            id: String(rec.id ?? `${activeNumber}-${index}-${rec.time ?? ''}`),
            sender: String(rec.sender ?? rec.from ?? 'Unknown'),
            text: String(rec.text ?? rec.body ?? rec.message ?? ''),
            time: String(rec.time ?? rec.createdAt ?? 'Just now'),
            isSample: Boolean(rec.isSample || modeIsPreview),
          };
        });

        setIsPreviewPayload(
          modeIsPreview || normalized.some((m) => m.isSample)
        );
        setMessages(normalized);
        setCountdown(POLL_INTERVAL_SECONDS);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error ? err.message : 'Unable to reach the SMS endpoint.'
          );
          setMessages([]);
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [activeNumber, endpoints.sms]
  );

  useEffect(() => {
    void loadMessages(false);
  }, [loadMessages]);

  useEffect(() => {
    if (!endpoints.isExternal || !autoRefresh) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void loadMessages(true);
          return POLL_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [endpoints.isExternal, autoRefresh, loadMessages]);

  const handleSelectCountry = (country: CountryOption) => {
    setSelectedCountry(country);
    setNumbers(country.numbers);
    setActiveNumber(country.numbers[0]);
    setSearchQuery('');
  };

  const handleCopyNumber = async (num: string, key: string) => {
    const ok = await copyToClipboard(num);
    if (ok) markCopied(key, `${num} copied`);
  };

  const handleCopyOtp = async (otp: string, key: string) => {
    const ok = await copyToClipboard(otp);
    if (ok) markCopied(key, `OTP ${otp} copied`);
  };

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) =>
      `${m.sender} ${m.text}`.toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  return (
    <div className="space-y-8">
      <section className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Temporary global phone numbers
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Choose a country, copy a virtual number, and view incoming SMS verification codes directly in one inbox.
        </p>
      </section>

      {/* Country Selector */}
      <section
        className="mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        aria-label="Select country"
      >
        {COUNTRIES.map((country) => {
          const isSelected = country.code === selectedCountry.code;
          return (
            <button
              key={country.code}
              type="button"
              onClick={() => handleSelectCountry(country)}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-500/10 text-white'
                  : 'border-slate-800/90 bg-[#0f1623] text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <CountryFlag code={country.code} />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{country.name}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                  {country.dialCode}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Split Numbers + SMS Inbox */}
      <section className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0f1623]">
        <div className="grid min-h-[420px] lg:grid-cols-12">
          {/* Numbers Column */}
          <div className="flex flex-col border-b border-slate-800/80 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
              <h2 className="text-sm font-semibold text-white">Available numbers</h2>
              <span className="text-xs text-emerald-400">{selectedCountry.name}</span>
            </div>

            <div className="flex-1 divide-y divide-slate-800/60">
              {loadingNumbers && numbers.length === 0 ? (
                <div className="space-y-3 p-5">
                  <div className="h-5 w-2/3 animate-pulse rounded bg-slate-800/70" />
                  <div className="h-5 w-1/2 animate-pulse rounded bg-slate-800/50" />
                </div>
              ) : (
                numbers.map((num) => {
                  const isActive = num === activeNumber;
                  const copyId = `num-${num}`;
                  return (
                    <div
                      key={num}
                      className={`flex items-center justify-between gap-2 px-5 py-4 transition ${
                        isActive ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveNumber(num)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`font-mono text-sm tabular-nums ${
                            isActive ? 'font-semibold text-emerald-300' : 'text-slate-100'
                          }`}
                        >
                          {num}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {endpoints.isExternal
                            ? 'Linked to custom Worker'
                            : 'Preview SMS line'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyNumber(num, copyId)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
                        aria-label={`Copy ${num}`}
                        title="Copy number"
                      >
                        {copiedKey === copyId ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Backend Connection Footer */}
            <div className="border-t border-slate-800/80 px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200">
                    {endpoints.isExternal ? 'Custom Worker linked' : 'Built-in API active'}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {endpoints.isExternal
                      ? endpoints.baseUrl
                      : 'Serving /api/numbers & /api/sms locally'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {endpoints.isExternal ? 'Edit API' : 'Connect'}
                </button>
              </div>
            </div>
          </div>

          {/* SMS Inbox Column */}
          <div className="flex flex-col lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-6 py-4">
              <div>
                <p className="text-xs text-slate-400">Selected number</p>
                <p className="mt-0.5 font-mono text-base font-semibold text-emerald-400 tabular-nums">
                  {activeNumber}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyNumber(activeNumber, 'active-num')}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'active-num' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy number
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => loadMessages(false)}
                  disabled={loadingMessages}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingMessages ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Search & Refresh Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/70 px-6 py-2.5">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter SMS sender or code"
                  aria-label="Filter SMS messages"
                  className="w-full rounded-lg bg-[#090d16] py-1.5 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/60"
                />
              </div>

              {endpoints.isExternal ? (
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    {autoRefresh && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    )}
                    {autoRefresh ? `Auto-refresh · ${countdown}s` : 'Paused'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoRefresh((prev) => !prev);
                      setCountdown(POLL_INTERVAL_SECONDS);
                    }}
                    className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white whitespace-nowrap shrink-0"
                  >
                    {autoRefresh ? (
                      <>
                        <Pause className="h-3 w-3" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        Resume
                      </>
                    )}
                  </button>
                </div>
              ) : isPreviewPayload ? (
                <span className="text-xs text-slate-400">
                  Sample data · Connect KV/webhook Worker for live SMS
                </span>
              ) : null}
            </div>

            {/* Messages List */}
            <div className="flex-1 divide-y divide-slate-800/70 overflow-y-auto">
              {error && (
                <div className="p-8 text-center">
                  <p className="text-sm text-rose-400">{error}</p>
                  <button
                    type="button"
                    onClick={() => loadMessages(false)}
                    className="mt-3 text-xs font-semibold text-emerald-400 underline underline-offset-2"
                  >
                    Retry request
                  </button>
                </div>
              )}

              {!error && loadingMessages && messages.length === 0 && (
                <div className="space-y-4 p-6">
                  {[0, 1].map((i) => (
                    <div key={i} className="space-y-2">
                      <div className="h-4 w-1/3 animate-pulse rounded bg-slate-800/70" />
                      <div className="h-4 w-4/5 animate-pulse rounded bg-slate-800/50" />
                    </div>
                  ))}
                </div>
              )}

              {!error && !loadingMessages && filteredMessages.length === 0 && (
                <div className="flex min-h-[260px] flex-col items-center justify-center px-6 py-12 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800/70 text-slate-400">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-200">
                    {searchQuery ? 'No matching SMS messages' : 'No SMS received yet'}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-slate-400">
                    {searchQuery
                      ? 'Clear your filter to view all messages for this number.'
                      : 'Incoming verification texts sent to this number will appear here automatically.'}
                  </p>
                </div>
              )}

              {filteredMessages.map((msg) => {
                const otp = extractOtp(msg.text);
                const otpKey = `sms-${msg.id}`;
                return (
                  <div key={msg.id} className="px-6 py-4 transition hover:bg-slate-800/30">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-slate-400">
                          <span className="font-semibold text-slate-200">{msg.sender}</span>
                          <span className="mx-2 text-slate-600">·</span>
                          <span className="tabular-nums">{msg.time}</span>
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                          {msg.text}
                        </p>
                      </div>
                      {otp && (
                        <button
                          type="button"
                          onClick={() => handleCopyOtp(otp, otpKey)}
                          className="shrink-0 rounded-lg bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 tabular-nums whitespace-nowrap"
                          title="Copy OTP code"
                        >
                          {copiedKey === otpKey ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Check className="h-3 w-3" />
                              Copied
                            </span>
                          ) : (
                            <span className="otp-code inline-flex items-center gap-1.5">
                              {otp}
                              <Copy className="h-3 w-3 opacity-80" />
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
