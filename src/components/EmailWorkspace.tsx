import {
  Check,
  Copy,
  ExternalLink,
  History,
  Inbox,
  Mail,
  Pause,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createMailbox,
  deleteMessage,
  fetchDomains,
  getMessageDetail,
  listMessages,
  refreshToken,
} from '../services/mailService';
import type {
  MailAccount,
  MailDomain,
  MailMessageDetail,
  MailMessageSummary,
} from '../types';
import {
  copyToClipboard,
  extractLinks,
  extractOtp,
  formatTimestamp,
  sanitizePrefix,
} from '../utils/extract';

const POLL_INTERVAL_SECONDS = 8;

interface EmailWorkspaceProps {
  activeAccount: MailAccount | null;
  onAccountChange: (account: MailAccount) => void;
  historyCount: number;
  onOpenHistory: () => void;
  onNotify: (message: string) => void;
  createTrigger: number;
}

export function EmailWorkspace({
  activeAccount,
  onAccountChange,
  historyCount,
  onOpenHistory,
  onNotify,
  createTrigger,
}: EmailWorkspaceProps) {
  const [domains, setDomains] = useState<MailDomain[]>([]);
  const [selectedDomain, setSelectedDomain] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customPrefix, setCustomPrefix] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [messages, setMessages] = useState<MailMessageSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'text' | 'html'>('text');
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(POLL_INTERVAL_SECONDS);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const lastTriggerRef = useRef(createTrigger);
  const initializedRef = useRef(false);

  const markCopied = useCallback((key: string, label: string) => {
    setCopiedKey(key);
    onNotify(label);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
  }, [onNotify]);

  const handleGenerate = useCallback(
    async (opts?: { customPrefix?: string; domain?: string }) => {
      setCreating(true);
      setCreateError(null);
      setListError(null);
      try {
        const cleanedPrefix = opts?.customPrefix ? sanitizePrefix(opts.customPrefix) : undefined;
        if (opts?.customPrefix && !cleanedPrefix) {
          setCreateError('Use letters, numbers, dots, underscores, or hyphens for the username.');
          setCreating(false);
          return;
        }
        const account = await createMailbox({
          domain: opts?.domain || selectedDomain || undefined,
          customPrefix: cleanedPrefix,
        });
        onAccountChange(account);
        setMessages([]);
        setSelectedId(null);
        setDetail(null);
        setMobileReaderOpen(false);
        setCustomPrefix('');
        setShowCustomForm(false);
        setCountdown(POLL_INTERVAL_SECONDS);
        onNotify(`Created ${account.address}`);
      } catch (err) {
        setCreateError(
          err instanceof Error ? err.message : 'Unable to reach the Mail.tm service right now.'
        );
      } finally {
        setCreating(false);
      }
    },
    [onAccountChange, onNotify, selectedDomain]
  );

  // Load available domains once on mount
  useEffect(() => {
    let active = true;
    fetchDomains()
      .then((list) => {
        if (!active) return;
        setDomains(list);
        if (list.length > 0) {
          setSelectedDomain((prev) => prev || list[0].domain);
        }
      })
      .catch(() => {
        // Domains will be retried when creating a mailbox
      });
    return () => {
      active = false;
    };
  }, []);

  // Automatically create an initial mailbox if none restored from localStorage
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    if (!activeAccount) {
      void handleGenerate();
    }
  }, [activeAccount, handleGenerate]);

  // Respond to top-bar "New inbox" action button
  useEffect(() => {
    if (createTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = createTrigger;
      void handleGenerate();
    }
  }, [createTrigger, handleGenerate]);

  const fetchInbox = useCallback(
    async (silent = false) => {
      if (!activeAccount) return;
      if (!silent) setLoadingList(true);
      setListError(null);
      try {
        const list = await listMessages(activeAccount.token);
        setMessages(list);
        setCountdown(POLL_INTERVAL_SECONDS);
      } catch (err) {
        if (err instanceof Error && err.name === 'UnauthorizedError') {
          try {
            const newToken = await refreshToken(activeAccount.address, activeAccount.password);
            const updated = { ...activeAccount, token: newToken };
            onAccountChange(updated);
            const list = await listMessages(newToken);
            setMessages(list);
            setCountdown(POLL_INTERVAL_SECONDS);
            return;
          } catch {
            setListError('This mailbox session expired. Create a new address to continue.');
            return;
          }
        }
        if (!silent) {
          setListError(
            err instanceof Error ? err.message : 'Could not load inbox messages.'
          );
        }
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [activeAccount, onAccountChange]
  );

  // Fetch messages immediately when switching accounts
  useEffect(() => {
    if (!activeAccount) return;
    setSelectedId(null);
    setDetail(null);
    setDetailError(null);
    setMobileReaderOpen(false);
    void fetchInbox(false);
  }, [activeAccount?.address]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown + auto-refresh interval
  useEffect(() => {
    if (!activeAccount || !autoRefresh) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          void fetchInbox(true);
          return POLL_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeAccount, autoRefresh, fetchInbox]);

  const openMessage = useCallback(
    async (msg: MailMessageSummary) => {
      if (!activeAccount) return;
      setSelectedId(msg.id);
      setMobileReaderOpen(true);
      setLoadingDetail(true);
      setDetailError(null);
      setViewMode('text');
      try {
        const full = await getMessageDetail(activeAccount.token, msg.id);
        setDetail(full);
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, seen: true } : m)));
        if (full.html && full.html.length > 0 && !full.text?.trim()) {
          setViewMode('html');
        }
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : 'Could not open this message.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [activeAccount]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (!activeAccount) return;
      setDeletingId(id);
      try {
        await deleteMessage(activeAccount.token, id);
        setMessages((prev) => prev.filter((m) => m.id !== id));
        if (selectedId === id) {
          setSelectedId(null);
          setDetail(null);
          setMobileReaderOpen(false);
        }
        onNotify('Message deleted');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Could not delete message');
      } finally {
        setDeletingId(null);
      }
    },
    [activeAccount, onNotify, selectedId]
  );

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => {
      const hay = `${m.subject} ${m.from?.address ?? ''} ${m.from?.name ?? ''} ${m.intro ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [messages, searchQuery]);

  const detailOtp = useMemo(() => {
    if (!detail) return null;
    const htmlPlain = detail.html?.join(' ').replace(/<[^>]+>/g, ' ') ?? '';
    return extractOtp(`${detail.subject} ${detail.text ?? ''} ${htmlPlain}`);
  }, [detail]);

  const detailLinks = useMemo(() => {
    if (!detail) return [];
    const source = [detail.text ?? '', ...(detail.html ?? [])].join('\n');
    return extractLinks(source);
  }, [detail]);

  const handleCopyAddress = async () => {
    if (!activeAccount) return;
    const ok = await copyToClipboard(activeAccount.address);
    if (ok) markCopied('address', 'Email address copied');
  };

  const handleCopyOtp = async (otp: string, key: string) => {
    const ok = await copyToClipboard(otp);
    if (ok) markCopied(key, `OTP ${otp} copied`);
  };

  const renderReaderBody = () => {
    if (loadingDetail) {
      return (
        <div className="space-y-4 p-6">
          <div className="h-6 w-2/3 animate-pulse rounded bg-slate-800/80" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-slate-800/60" />
          <div className="mt-6 space-y-2.5">
            <div className="h-4 w-full animate-pulse rounded bg-slate-800/50" />
            <div className="h-4 w-11/12 animate-pulse rounded bg-slate-800/50" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-slate-800/50" />
          </div>
        </div>
      );
    }

    if (detailError) {
      return (
        <div className="flex h-full min-h-[280px] flex-col items-center justify-center p-8 text-center">
          <p className="text-sm text-rose-400">{detailError}</p>
        </div>
      );
    }

    if (!detail) {
      return (
        <div className="flex h-full min-h-[340px] flex-col items-center justify-center p-8 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800/70 text-slate-400">
            <Mail className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-slate-200">Select a message to read</p>
          <p className="mt-1 max-w-xs text-xs text-slate-400">
            Verification codes and links are extracted automatically as soon as an email arrives.
          </p>
        </div>
      );
    }

    const hasHtml = Boolean(detail.html && detail.html.length > 0);
    const htmlContent = hasHtml ? detail.html!.join('\n') : '';

    return (
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="border-b border-slate-800/80 px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-lg font-semibold leading-snug text-white">
                {detail.subject || '(No subject)'}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                <span className="text-slate-300">
                  {detail.from?.name ? `${detail.from.name} <${detail.from.address}>` : detail.from?.address || 'Unknown sender'}
                </span>
                <span className="mx-2 text-slate-600">·</span>
                <span className="tabular-nums">
                  {new Date(detail.createdAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleDelete(detail.id)}
                disabled={deletingId === detail.id}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                aria-label="Delete message"
                title="Delete message"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileReaderOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white lg:hidden"
                aria-label="Close message"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Detected OTP banner */}
          {detailOtp && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-500/10 px-4 py-3">
              <div>
                <p className="text-xs font-medium text-emerald-300">Detected verification code</p>
                <p className="otp-code mt-0.5 font-mono text-2xl font-bold text-white tabular-nums">
                  {detailOtp}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyOtp(detailOtp, `detail-${detail.id}`)}
                className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                {copiedKey === `detail-${detail.id}` ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied code
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy code
                  </>
                )}
              </button>
            </div>
          )}

          {/* View mode toggle when HTML exists */}
          {hasHtml && (
            <div className="mt-4 flex items-center gap-1 rounded-lg bg-[#090d16] p-1 w-fit">
              <button
                type="button"
                onClick={() => setViewMode('text')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  viewMode === 'text'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Plain text
              </button>
              <button
                type="button"
                onClick={() => setViewMode('html')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  viewMode === 'html'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                HTML preview
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {viewMode === 'html' && hasHtml ? (
            <iframe
              title={detail.subject || 'Email HTML content'}
              sandbox=""
              srcDoc={`<!doctype html><html><head><style>body{font-family:sans-serif;font-size:14px;line-height:1.6;color:#0f172a;padding:16px;margin:0;word-break:break-word;}img{max-width:100%;height:auto;}a{color:#059669;}</style></head><body>${htmlContent}</body></html>`}
              className="min-h-[340px] w-full rounded-xl bg-white"
            />
          ) : (
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-200">
              {detail.text?.trim() || 'This message has no plain-text body. Switch to HTML preview to inspect it.'}
            </pre>
          )}

          {detailLinks.length > 0 && (
            <div className="mt-6 border-t border-slate-800/80 pt-4">
              <p className="text-xs font-medium text-slate-400">Extracted links</p>
              <div className="mt-2 space-y-1.5">
                {detailLinks.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 truncate rounded-lg px-2 py-1.5 text-xs text-emerald-400 transition hover:bg-slate-800/60 hover:text-emerald-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-mono">{url}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Hero & Generator */}
      <section className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Instant disposable email and OTP inbox
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Receive sign-up links and one-time verification codes with a real temporary address without exposing your personal inbox.
        </p>
      </section>

      {/* Address Generator Surface */}
      <section className="mx-auto max-w-4xl rounded-2xl border border-slate-800/90 bg-[#0f1623] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="temp-email-output" className="sr-only">
              Your temporary email address
            </label>
            <input
              id="temp-email-output"
              type="text"
              readOnly
              value={
                creating
                  ? 'Creating disposable address...'
                  : activeAccount?.address ?? 'Ready to generate'
              }
              className="w-full rounded-xl border border-slate-700/90 bg-[#090d16] px-4 py-3 font-mono text-sm text-emerald-400 sm:text-base focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyAddress}
              disabled={!activeAccount || creating}
              className="flex h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial whitespace-nowrap shrink-0"
            >
              {copiedKey === 'address' ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleGenerate()}
              disabled={creating}
              className="flex h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 text-sm font-medium text-slate-100 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${creating ? 'animate-spin' : ''}`} />
              New
            </button>
          </div>
        </div>

        {/* Custom address builder */}
        {showCustomForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerate({ customPrefix, domain: selectedDomain });
            }}
            className="mt-4 flex flex-col gap-2.5 border-t border-slate-800/80 pt-4 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center overflow-hidden rounded-xl border border-slate-700/90 bg-[#090d16] focus-within:border-emerald-500">
              <input
                type="text"
                value={customPrefix}
                onChange={(e) => setCustomPrefix(e.target.value)}
                placeholder="custom.name"
                aria-label="Custom email prefix"
                className="w-full bg-transparent px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <span className="select-none px-1 text-slate-500">@</span>
              <select
                value={selectedDomain}
                onChange={(e) => setSelectedDomain(e.target.value)}
                aria-label="Email domain"
                className="bg-[#090d16] py-2.5 pl-1 pr-3 font-mono text-sm text-slate-300 focus:outline-none"
              >
                {domains.length === 0 ? (
                  <option value="">loading...</option>
                ) : (
                  domains.map((d) => (
                    <option key={d.id} value={d.domain}>
                      {d.domain}
                    </option>
                  ))
                )}
              </select>
            </div>
            <button
              type="submit"
              disabled={creating || !customPrefix.trim()}
              className="rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Create custom
            </button>
          </form>
        )}

        {createError && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            <span>{createError}</span>
            <button
              type="button"
              onClick={() => handleGenerate()}
              className="font-semibold text-rose-200 underline underline-offset-2 whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Quiet unboxed metadata & secondary actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-3.5 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-2 tabular-nums">
              {autoRefresh && activeAccount ? (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              ) : null}
              {autoRefresh ? `Auto-refresh · ${countdown}s` : 'Auto-refresh paused'}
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
            <span className="text-slate-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => fetchInbox(false)}
              disabled={!activeAccount || loadingList}
              className="text-emerald-400 transition hover:text-emerald-300 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {loadingList ? 'Refreshing...' : 'Refresh now'}
            </button>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowCustomForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-slate-300 transition hover:text-white whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {showCustomForm ? 'Hide custom' : 'Custom prefix'}
            </button>
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex items-center gap-1.5 text-slate-300 transition hover:text-white tabular-nums whitespace-nowrap shrink-0"
            >
              <History className="h-3.5 w-3.5" />
              History · {historyCount}
            </button>
          </div>
        </div>
      </section>

      {/* Split-pane Live Inbox */}
      <section className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0f1623]">
        <div className="grid min-h-[440px] lg:grid-cols-12">
          {/* Message List Column */}
          <div className="flex flex-col border-b border-slate-800/80 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-white">Inbox</h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {messages.length} {messages.length === 1 ? 'message' : 'messages'}
              </span>
            </div>

            {/* Search filter */}
            <div className="border-b border-slate-800/70 px-4 py-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by sender or subject"
                  aria-label="Filter inbox messages"
                  className="w-full rounded-lg bg-[#090d16] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/60"
                />
              </div>
            </div>

            {/* Rows */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
              {listError && (
                <div className="p-6 text-center text-xs text-rose-300">
                  <p>{listError}</p>
                  <button
                    type="button"
                    onClick={() => fetchInbox(false)}
                    className="mt-2 font-semibold text-rose-200 underline underline-offset-2"
                  >
                    Try again
                  </button>
                </div>
              )}

              {!listError && loadingList && messages.length === 0 && (
                <div className="space-y-3 p-5">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="space-y-2">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-slate-800/70" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-slate-800/50" />
                    </div>
                  ))}
                </div>
              )}

              {!listError && !loadingList && filteredMessages.length === 0 && (
                <div className="flex min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800/70 text-slate-400">
                    <Inbox className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-200">
                    {searchQuery ? 'No matching emails' : 'Waiting for incoming mail'}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-slate-400">
                    {searchQuery
                      ? 'Clear your filter to see all messages in this inbox.'
                      : 'Send a test message or verification code to the address above. It will appear here automatically.'}
                  </p>
                  {!searchQuery && activeAccount && (
                    <button
                      type="button"
                      onClick={handleCopyAddress}
                      className="mt-4 rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      Copy address
                    </button>
                  )}
                </div>
              )}

              {filteredMessages.map((msg) => {
                const otp = extractOtp(`${msg.subject} ${msg.intro ?? ''}`);
                const isSelected = msg.id === selectedId;
                return (
                  <div
                    key={msg.id}
                    className={`group flex flex-col gap-2 px-5 py-3.5 transition ${
                      isSelected ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openMessage(msg)}
                      className="w-full text-left"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <p
                          className={`truncate text-sm ${
                            msg.seen ? 'font-medium text-slate-200' : 'font-semibold text-white'
                          }`}
                        >
                          {msg.subject || '(No subject)'}
                        </p>
                        <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                          {formatTimestamp(msg.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {msg.from?.name || msg.from?.address || 'Unknown sender'}
                      </p>
                      {msg.intro && (
                        <p className="mt-1 line-clamp-1 text-xs text-slate-500">{msg.intro}</p>
                      )}
                    </button>

                    {otp && (
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-xs text-slate-400">
                          OTP:{' '}
                          <span className="otp-code font-mono font-semibold text-emerald-400 tabular-nums">
                            {otp}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyOtp(otp, `row-${msg.id}`)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/15 whitespace-nowrap shrink-0"
                        >
                          {copiedKey === `row-${msg.id}` ? (
                            <>
                              <Check className="h-3 w-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy OTP
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop Reader Pane */}
          <div className="hidden lg:col-span-7 lg:flex lg:flex-col">
            {renderReaderBody()}
          </div>
        </div>
      </section>

      {/* Mobile Reader Modal */}
      {mobileReaderOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm lg:hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => setMobileReaderOpen(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1623] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderReaderBody()}
          </div>
        </div>
      )}
    </div>
  );
}
