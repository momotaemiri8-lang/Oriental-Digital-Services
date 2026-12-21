import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Eye,
  EyeOff,
  FileUp,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { mediaUrl, resolveMediaUrl } from '../../assets/media';
import { apiRequest, formatNgn, uploadRealFile } from '../../services/apiClient';
import type {
  AiFeatureMode,
  AiFeatureModes,
  AiRequestRecord,
  AiRequestStatus,
  PartnerLogoItem,
  PortfolioItem,
  SectionVisibility,
  ServiceCategory,
  SiteConfig,
} from '../../types';

const LUX_MEDIA_PRESETS = [
  { key: 'media:luxHeroStudio', label: 'Hero Studio (Black & Gold)' },
  { key: 'media:luxDesignBranding', label: 'Design & Branding Kit' },
  { key: 'media:luxPhotoEditing', label: 'Photo Editing Workstation' },
  { key: 'media:luxDocumentPrep', label: 'Document Prep Executive Pack' },
  { key: 'media:luxShippingCustoms', label: 'Shipping & Customs Logistics' },
  { key: 'media:luxTravelFlights', label: 'Travel & Flight Desk' },
];

function useMediaPresets() {
  const [uploaded, setUploaded] = useState<Array<{ key: string; label: string }>>([]);
  useEffect(() => {
    let alive = true;
    apiRequest<{ items: Array<{ key: string; custom: boolean; entry: { alt: string } | null }> }>('/api/admin/media')
      .then((res) => {
        if (!alive) return;
        setUploaded(
          res.items
            .filter((i) => i.entry)
            .map((i) => ({ key: `media:${i.key}`, label: `Uploaded · ${i.entry?.alt || i.key}` }))
        );
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return [...LUX_MEDIA_PRESETS, ...uploaded];
}

const FEATURE_LABELS: Array<{ key: keyof AiFeatureModes; label: string; desc: string }> = [
  { key: 'chat', label: 'AI Studio Assistant (Chat)', desc: 'Homepage & floating chat guidance' },
  { key: 'brief', label: 'AI Design Brief Studio', desc: 'Structured creative project briefs' },
  { key: 'document', label: 'AI Document Generator', desc: 'Business letters, drafts & checklists' },
  { key: 'photo', label: 'AI Photo Plan / Enhancer', desc: 'Retouching specs & framing plans' },
];

const STATUS_BADGE: Record<AiRequestStatus, { label: string; cls: string }> = {
  auto_completed: {
    label: 'Auto Completed',
    cls: 'border-emerald-500/35 bg-[#0A1F14] text-emerald-300',
  },
  needs_manual_review: {
    label: 'Needs Manual Review',
    cls: 'border-[#D4AF37]/60 bg-[#1C1608] text-[#FACC15]',
  },
  in_progress: {
    label: 'In Progress',
    cls: 'border-sky-500/40 bg-[#0D1A26] text-sky-200',
  },
  delivered: {
    label: 'Delivered',
    cls: 'border-[#D4AF37]/40 bg-[#181818] text-[#F5D76E]',
  },
};

export function AdminAiQueuePanel({
  siteConfig,
  onRefreshBootstrap,
  onNotify,
  onQueueChanged,
}: {
  siteConfig: SiteConfig;
  onRefreshBootstrap: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onQueueChanged?: () => void;
}) {
  const [requests, setRequests] = useState<AiRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [featureFilter, setFeatureFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modes, setModes] = useState<AiFeatureModes>(
    siteConfig.aiFeatureModes ?? {
      chat: 'auto',
      brief: 'auto',
      document: 'auto',
      photo: 'auto',
    }
  );
  const [savingModes, setSavingModes] = useState(false);

  // Selected edit buffer
  const [overrideText, setOverrideText] = useState('');
  const [nextStatus, setNextStatus] = useState<AiRequestStatus>('in_progress');
  const [quotedPrice, setQuotedPrice] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [finalFileId, setFinalFileId] = useState<string | undefined>(undefined);
  const [finalFileName, setFinalFileName] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [savingItem, setSavingItem] = useState(false);

  useEffect(() => {
    if (siteConfig.aiFeatureModes) setModes(siteConfig.aiFeatureModes);
  }, [siteConfig.aiFeatureModes]);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (featureFilter !== 'all') qs.set('feature', featureFilter);
      const res = await apiRequest<{ requests: AiRequestRecord[] }>(
        `/api/admin/ai-requests${qs.toString() ? `?${qs.toString()}` : ''}`
      );
      setRequests(res.requests);
      if (res.requests.length > 0 && !res.requests.some((r) => r.id === selectedId)) {
        const first = res.requests[0];
        setSelectedId(first.id);
        setOverrideText(first.manualOverrideOutput ?? first.aiOutput);
        setNextStatus(first.status);
        setQuotedPrice(first.quotedPriceNgn !== undefined ? String(first.quotedPriceNgn) : '');
        setAdminNote(first.adminNote ?? '');
        setFinalFileId(first.finalFileId);
        setFinalFileName(first.finalFileName);
      } else if (res.requests.length === 0) {
        setSelectedId(null);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load AI queue', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, featureFilter, selectedId, onNotify]);

  useEffect(() => {
    void loadQueue();
  }, [statusFilter, featureFilter]);

  const selectRecord = (rec: AiRequestRecord) => {
    setSelectedId(rec.id);
    setOverrideText(rec.manualOverrideOutput ?? rec.aiOutput);
    setNextStatus(rec.status);
    setQuotedPrice(rec.quotedPriceNgn !== undefined ? String(rec.quotedPriceNgn) : '');
    setAdminNote(rec.adminNote ?? '');
    setFinalFileId(rec.finalFileId);
    setFinalFileName(rec.finalFileName);
  };

  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const toggleMode = async (feature: keyof AiFeatureModes, next: AiFeatureMode) => {
    const nextModes = { ...modes, [feature]: next };
    setModes(nextModes);
    setSavingModes(true);
    try {
      await apiRequest('/api/admin/site-config', {
        method: 'PATCH',
        body: JSON.stringify({ aiFeatureModes: nextModes }),
      });
      await onRefreshBootstrap();
      onNotify(
        `${feature.toUpperCase()} set to ${next === 'manual_approval' ? 'Manual Approval Required' : 'Fully Automated'}`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save AI mode', 'error');
    } finally {
      setSavingModes(false);
    }
  };

  const handleUploadFinal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const stored = await uploadRealFile(file, { kind: 'deliverable' });
      setFinalFileId(stored.id);
      setFinalFileName(stored.name);
      onNotify(`Attached ${stored.name}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveOverride = async () => {
    if (!selected) return;
    setSavingItem(true);
    try {
      const payload: Record<string, unknown> = {
        status: nextStatus,
        manualOverrideOutput: overrideText,
        adminNote,
        notifyCustomer,
      };
      if (quotedPrice.trim() !== '') payload.quotedPriceNgn = Number(quotedPrice);
      if (finalFileId) {
        payload.finalFileId = finalFileId;
        payload.finalFileName = finalFileName || 'final-deliverable';
      }
      const res = await apiRequest<{ request: AiRequestRecord }>(
        `/api/admin/ai-requests/${selected.id}`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      );
      setRequests((prev) => prev.map((r) => (r.id === res.request.id ? res.request : r)));
      onQueueChanged?.();
      onNotify('AI request updated & customer notified', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feature Mode Toggles */}
      <div className="rounded-xl border border-[#D4AF37]/30 bg-[#121212] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-[#FACC15]" />
              AI Automation &amp; Manual Approval Controls
            </h2>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Toggle any AI workflow between instant automated delivery and manual admin approval before finalization.
            </p>
          </div>
          {savingModes && <span className="text-xs text-[#F5D76E]">Saving policy...</span>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_LABELS.map((f) => {
            const current = modes[f.key] ?? 'auto';
            return (
              <div
                key={f.key}
                className="rounded-xl border border-[#2A2A2A] bg-[#181818] p-4"
              >
                <p className="text-xs font-bold text-white">{f.label}</p>
                <p className="mt-0.5 text-[11px] text-[#A3A3A3]">{f.desc}</p>
                <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg border border-[#2A2A2A] bg-[#0A0A0A] p-1">
                  <button
                    type="button"
                    disabled={savingModes}
                    onClick={() => void toggleMode(f.key, 'auto')}
                    className={`rounded-md px-2 py-1.5 text-[10px] font-bold transition ${
                      current === 'auto'
                        ? 'bg-[#FACC15] text-[#0A0A0A]'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    disabled={savingModes}
                    onClick={() => void toggleMode(f.key, 'manual_approval')}
                    className={`rounded-md px-2 py-1.5 text-[10px] font-bold transition ${
                      current === 'manual_approval'
                        ? 'bg-[#D4AF37] text-[#0A0A0A]'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    Manual Review
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter AI requests by status"
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="needs_manual_review">Needs Manual Review</option>
            <option value="in_progress">In Progress</option>
            <option value="auto_completed">Auto Completed</option>
            <option value="delivered">Delivered</option>
          </select>
          <select
            value={featureFilter}
            onChange={(e) => setFeatureFilter(e.target.value)}
            aria-label="Filter AI requests by feature"
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">All AI Features</option>
            <option value="chat">AI Assistant Chat</option>
            <option value="brief">Design Brief Studio</option>
            <option value="document">Document Generator</option>
            <option value="photo">Photo Enhancer Plan</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#121212] px-3.5 py-2 text-xs font-semibold text-[#F5D76E] hover:border-[#FACC15]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Queue
        </button>
      </div>

      {/* Master / Detail Intervention Panel */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] lg:col-span-5">
          <div className="border-b border-[#2A2A2A] px-4 py-3 text-xs font-bold text-[#F5D76E]">
            AI Requests ({requests.length})
          </div>
          <div className="max-h-[580px] divide-y divide-[#2A2A2A] overflow-y-auto">
            {requests.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#A3A3A3]">
                No AI requests match the selected filter yet.
              </div>
            ) : (
              requests.map((rec) => {
                const badge = STATUS_BADGE[rec.status] ?? STATUS_BADGE.auto_completed;
                const active = rec.id === selectedId;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => selectRecord(rec)}
                    className={`block w-full p-4 text-left transition ${
                      active ? 'bg-[#1C1608]' : 'hover:bg-[#181818]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D4AF37]">
                        {rec.feature}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-xs font-bold text-white">{rec.title}</p>
                    <p className="mt-1 truncate text-[11px] text-[#A3A3A3]">{rec.inputSummary}</p>
                    <p className="mt-1.5 text-[10px] text-[#737373]">
                      {rec.userName || 'Guest visitor'} ·{' '}
                      {new Date(rec.createdAt).toLocaleString()}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 lg:col-span-7">
          {!selected ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-[#A3A3A3]">
              <Bot className="mb-2 h-6 w-6 text-[#D4AF37]" />
              Select an AI request to inspect, override, quote, or attach a final file.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2A2A2A] pb-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
                    {selected.feature} · {selected.id}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-white">{selected.title}</h3>
                  <p className="text-xs text-[#A3A3A3]">
                    Customer: {selected.userName || 'Guest'}{' '}
                    {selected.userEmail ? `(${selected.userEmail})` : ''}
                  </p>
                </div>
                {selected.quotedPriceNgn !== undefined && (
                  <p className="font-mono text-sm font-bold text-[#FACC15]">
                    {formatNgn(selected.quotedPriceNgn)}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#181818] p-3.5 text-xs">
                <p className="font-semibold text-[#F5D76E]">Original User Input</p>
                <p className="mt-1 whitespace-pre-wrap text-[#D4D4D4]">
                  {selected.inputData || selected.inputSummary}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#F5D76E]">
                  AI Output / Manual Admin Override
                </label>
                <textarea
                  rows={6}
                  value={overrideText}
                  onChange={(e) => setOverrideText(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2.5 font-mono text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#A3A3A3]">Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as AiRequestStatus)}
                    className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="needs_manual_review">Needs Manual Review</option>
                    <option value="in_progress">In Progress</option>
                    <option value="auto_completed">Auto Completed</option>
                    <option value="delivered">Delivered</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#A3A3A3]">
                    Adjusted Quote Price (NGN)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={quotedPrice}
                    onChange={(e) => setQuotedPrice(e.target.value)}
                    placeholder="e.g. 15000"
                    className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 font-mono text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#A3A3A3]">
                  Admin Note (shared with customer if notified)
                </label>
                <input
                  type="text"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Optional correction summary or delivery instructions..."
                  className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#181818] p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-white">Corrected Final File</p>
                  <p className="text-[11px] text-[#A3A3A3]">
                    {finalFileName ? `Attached: ${finalFileName}` : 'No override file attached yet'}
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#121212] px-3.5 py-1.5 text-xs font-semibold text-[#F5D76E] hover:border-[#FACC15]">
                  <FileUp className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={uploading}
                    className="hidden"
                    onChange={(e) => void handleUploadFinal(e)}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="flex items-center gap-2 text-xs text-[#D4D4D4]">
                  <input
                    type="checkbox"
                    checked={notifyCustomer}
                    onChange={(e) => setNotifyCustomer(e.target.checked)}
                    className="accent-[#FACC15]"
                  />
                  Notify linked customer account
                </label>
                <button
                  type="button"
                  disabled={savingItem}
                  onClick={() => void handleSaveOverride()}
                  className="inline-flex items-center gap-2 rounded-full bg-[#FACC15] px-5 py-2.5 text-xs font-bold text-[#0A0A0A] transition hover:bg-[#FDE047] disabled:opacity-45"
                >
                  <Check className="h-3.5 w-3.5" />
                  {savingItem ? 'Saving...' : 'Save Intervention & Update'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminSectionTogglesCard({
  configDraft,
  setConfigDraft,
  onSave,
  onNotify,
}: {
  configDraft: SiteConfig;
  setConfigDraft: React.Dispatch<React.SetStateAction<SiteConfig>>;
  onSave: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const mediaPresets = useMediaPresets();
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerSub, setNewPartnerSub] = useState('');
  const [uploadingHero, setUploadingHero] = useState(false);

  const vis: SectionVisibility = configDraft.sectionVisibility ?? {
    aiHub: true,
    portfolio: true,
    services: true,
    testimonials: true,
    partnerLogos: true,
    process: true,
    faq: true,
  };

  const toggleSection = (key: keyof SectionVisibility) => {
    setConfigDraft((p) => ({
      ...p,
      sectionVisibility: { ...vis, [key]: !vis[key] },
    }));
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHero(true);
    try {
      const stored = await uploadRealFile(file, { kind: 'customer_upload' });
      setConfigDraft((p) => ({ ...p, heroImageUrl: `/api/files/${stored.id}` }));
      onNotify('Hero image uploaded — click Save to publish', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingHero(false);
      e.target.value = '';
    }
  };

  const partners: PartnerLogoItem[] = configDraft.partnerLogos ?? [];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#D4AF37]/30 bg-[#121212] p-6">
        <h2 className="text-base font-bold text-white">
          Dynamic Hero Media, About Content &amp; Maintenance Banner
        </h2>
        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <input
            type="text"
            placeholder="Hero Eyebrow"
            value={configDraft.heroEyebrow}
            onChange={(e) => setConfigDraft((p) => ({ ...p, heroEyebrow: e.target.value }))}
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          />
          <select
            value={configDraft.currencyDisplay || 'NGN'}
            onChange={(e) => setConfigDraft((p) => ({ ...p, currencyDisplay: e.target.value }))}
            aria-label="Currency display label"
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          >
            <option value="NGN">Currency: NGN (Nigerian Naira)</option>
            <option value="USD">Currency Label: USD</option>
            <option value="GBP">Currency Label: GBP</option>
            <option value="EUR">Currency Label: EUR</option>
          </select>
          <textarea
            rows={2}
            placeholder="Hero Subtitle"
            value={configDraft.heroSubtitle}
            onChange={(e) => setConfigDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white sm:col-span-2"
          />
          <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
            <select
              value={
                mediaPresets.some((x) => x.key === configDraft.heroImageUrl)
                  ? configDraft.heroImageUrl
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) setConfigDraft((p) => ({ ...p, heroImageUrl: e.target.value }));
              }}
              className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
            >
              <option value="">Choose built-in hero visual...</option>
              {mediaPresets.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Or custom Hero Image URL (https://... or media:luxHeroStudio)"
              value={configDraft.heroImageUrl ?? ''}
              onChange={(e) => setConfigDraft((p) => ({ ...p, heroImageUrl: e.target.value }))}
              className="flex-1 rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
            />
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#181818] px-3 py-2 font-semibold text-[#F5D76E]">
              <FileUp className="h-3.5 w-3.5" />
              {uploadingHero ? 'Uploading...' : 'Upload'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingHero}
                className="hidden"
                onChange={(e) => void handleHeroUpload(e)}
              />
            </label>
          </div>
          <textarea
            rows={3}
            placeholder="About page company story (displayed on /about)"
            value={configDraft.aboutText ?? ''}
            onChange={(e) => setConfigDraft((p) => ({ ...p, aboutText: e.target.value }))}
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white sm:col-span-2"
          />
          <input
            type="text"
            placeholder="Instagram URL"
            value={configDraft.socialLinks?.instagram ?? ''}
            onChange={(e) =>
              setConfigDraft((p) => ({
                ...p,
                socialLinks: { ...p.socialLinks, instagram: e.target.value },
              }))
            }
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          />
          <input
            type="text"
            placeholder="Facebook URL"
            value={configDraft.socialLinks?.facebook ?? ''}
            onChange={(e) =>
              setConfigDraft((p) => ({
                ...p,
                socialLinks: { ...p.socialLinks, facebook: e.target.value },
              }))
            }
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          />
          <input
            type="text"
            placeholder="X / Twitter URL"
            value={configDraft.socialLinks?.x ?? ''}
            onChange={(e) =>
              setConfigDraft((p) => ({
                ...p,
                socialLinks: { ...p.socialLinks, x: e.target.value },
              }))
            }
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          />
          <input
            type="text"
            placeholder="LinkedIn URL"
            value={configDraft.socialLinks?.linkedin ?? ''}
            onChange={(e) =>
              setConfigDraft((p) => ({
                ...p,
                socialLinks: { ...p.socialLinks, linkedin: e.target.value },
              }))
            }
            className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          />
        </div>

        {/* Maintenance Banner Toggle */}
        <div className="mt-5 rounded-xl border border-[#D4AF37]/30 bg-[#181408] p-4">
          <label className="flex items-center gap-2 text-xs font-bold text-[#FACC15]">
            <input
              type="checkbox"
              checked={Boolean(configDraft.maintenanceMode)}
              onChange={(e) =>
                setConfigDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))
              }
              className="accent-[#FACC15]"
            />
            Enable Global Maintenance / Notice Banner
          </label>
          <input
            type="text"
            placeholder="Maintenance banner message shown at top of all pages..."
            value={configDraft.maintenanceMessage ?? ''}
            onChange={(e) => setConfigDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
            className="mt-2.5 w-full rounded-xl border border-[#D4AF37]/30 bg-[#0A0A0A] px-3 py-2 text-xs text-white"
          />
        </div>

        {/* Homepage Section Visibility Toggles */}
        <div className="mt-5">
          <p className="text-xs font-bold text-[#F5D76E]">Homepage Section Visibility</p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['aiHub', 'AI Quick-Access Hub'],
                ['portfolio', 'Portfolio / Case Studies'],
                ['services', 'Core Services & Rates'],
                ['testimonials', 'Verified Testimonials'],
                ['partnerLogos', 'Partner Logos Strip'],
                ['process', '4-Step Process'],
                ['faq', 'FAQ Accordion'],
              ] as Array<[keyof SectionVisibility, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white"
              >
                <input
                  type="checkbox"
                  checked={vis[key] !== false}
                  onChange={() => toggleSection(key)}
                  className="accent-[#FACC15]"
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Partner Logos List */}
        <div className="mt-5">
          <p className="text-xs font-bold text-[#F5D76E]">
            Partner Logos (Displayed Only When Non-Empty)
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Partner Name"
              value={newPartnerName}
              onChange={(e) => setNewPartnerName(e.target.value)}
              className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Role / Tag (optional)"
              value={newPartnerSub}
              onChange={(e) => setNewPartnerSub(e.target.value)}
              className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!newPartnerName.trim()) return;
                const item: PartnerLogoItem = {
                  id: `pt_${Date.now()}`,
                  name: newPartnerName.trim(),
                  subtitle: newPartnerSub.trim() || undefined,
                };
                setConfigDraft((p) => ({
                  ...p,
                  partnerLogos: [...(p.partnerLogos ?? []), item],
                }));
                setNewPartnerName('');
                setNewPartnerSub('');
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#D4AF37]/40 bg-[#181818] px-3 py-2 text-xs font-semibold text-[#F5D76E]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Partner
            </button>
          </div>
          {partners.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {partners.map((pt) => (
                <span
                  key={pt.id}
                  className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/30 bg-[#181818] px-3 py-1 text-xs text-white"
                >
                  {pt.name}
                  <button
                    type="button"
                    onClick={() =>
                      setConfigDraft((p) => ({
                        ...p,
                        partnerLogos: (p.partnerLogos ?? []).filter((x) => x.id !== pt.id),
                      }))
                    }
                    className="text-rose-300"
                    aria-label={`Remove ${pt.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void onSave()}
          className="mt-6 rounded-full bg-[#FACC15] px-6 py-2.5 text-xs font-bold text-[#0A0A0A] transition hover:bg-[#FDE047]"
        >
          Save Extended CMS Settings
        </button>
      </div>
    </div>
  );
}

export function AdminPortfolioCmsPanel({
  onRefreshBootstrap,
  onNotify,
}: {
  onRefreshBootstrap: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const mediaPresets = useMediaPresets();
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Graphic Design');
  const [turnaround, setTurnaround] = useState('24–48h');
  const [summary, setSummary] = useState('');
  const [imageUrl, setImageUrl] = useState('media:luxDesignBranding');
  const [targetRoute, setTargetRoute] = useState<PortfolioItem['targetRoute']>('services');
  const [targetCategory, setTargetCategory] = useState<ServiceCategory | 'all'>('design');
  const [uploading, setUploading] = useState(false);

  const loadPortfolio = useCallback(async () => {
    try {
      const res = await apiRequest<{ portfolioItems: PortfolioItem[] }>('/api/admin/portfolio');
      setItems(res.portfolioItems);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load portfolio', 'error');
    }
  }, [onNotify]);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const stored = await uploadRealFile(file, { kind: 'customer_upload' });
      setImageUrl(`/api/files/${stored.id}`);
      onNotify(`Uploaded ${stored.name}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image upload failed', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAdd = async () => {
    if (!title.trim() || !summary.trim()) {
      onNotify('Enter title and summary', 'info');
      return;
    }
    try {
      await apiRequest('/api/admin/portfolio', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          turnaround,
          summary,
          imageUrl,
          targetRoute,
          targetCategory,
          visible: true,
        }),
      });
      setTitle('');
      setSummary('');
      await loadPortfolio();
      await onRefreshBootstrap();
      onNotify('Portfolio case study added', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add item', 'error');
    }
  };

  const moveItem = async (idx: number, delta: -1 | 1) => {
    const target = items[idx + delta];
    const current = items[idx];
    if (!target || !current) return;
    try {
      await Promise.all([
        apiRequest(`/api/admin/portfolio/${current.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ order: target.order }),
        }),
        apiRequest(`/api/admin/portfolio/${target.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ order: current.order }),
        }),
      ]);
      await loadPortfolio();
      await onRefreshBootstrap();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reorder failed', 'error');
    }
  };

  const toggleVisible = async (item: PortfolioItem) => {
    await apiRequest(`/api/admin/portfolio/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visible: !item.visible }),
    });
    await loadPortfolio();
    await onRefreshBootstrap();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/admin/portfolio/${id}`, { method: 'DELETE' });
    await loadPortfolio();
    await onRefreshBootstrap();
    onNotify('Portfolio item deleted', 'info');
  };

  return (
    <div className="rounded-xl border border-[#D4AF37]/30 bg-[#121212] p-6">
      <h2 className="text-base font-bold text-white">Portfolio &amp; Case Studies Manager</h2>
      <p className="mt-1 text-xs text-[#A3A3A3]">
        Add, reorder, show/hide, or remove showcase cards displayed on the Homepage and /portfolio page.
      </p>

      <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3">
        <input
          type="text"
          placeholder="Case Study Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
        />
        <input
          type="text"
          placeholder="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
        />
        <input
          type="text"
          placeholder="Turnaround (e.g. 24–48h)"
          value={turnaround}
          onChange={(e) => setTurnaround(e.target.value)}
          className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
        />
        <select
          value={targetRoute}
          onChange={(e) => setTargetRoute(e.target.value as PortfolioItem['targetRoute'])}
          className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
        >
          <option value="services">Target: Services Catalogue</option>
          <option value="photo-centre">Target: Photo Centre</option>
          <option value="document-centre">Target: Document Centre</option>
          <option value="travel">Target: Travel Desk</option>
          <option value="ai-design">Target: AI Brief Studio</option>
        </select>
        <select
          value={mediaPresets.some((x) => x.key === imageUrl) ? imageUrl : ''}
          onChange={(e) => {
            if (e.target.value) setImageUrl(e.target.value);
          }}
          className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
        >
          <option value="">Choose built-in image...</option>
          {mediaPresets.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <input
            type="text"
            placeholder="Image URL or media:lux..."
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
          />
          <label className="inline-flex cursor-pointer items-center rounded-xl border border-[#D4AF37]/40 bg-[#181818] px-2.5 text-[#F5D76E]">
            <FileUp className="h-3.5 w-3.5" />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              className="hidden"
              onChange={(e) => void handleUploadImage(e)}
            />
          </label>
        </div>
        <input
          type="text"
          placeholder="Brief description / outcome summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white sm:col-span-2"
        />
        <button
          type="button"
          onClick={() => void handleAdd()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FACC15] px-4 py-2 font-bold text-[#0A0A0A] hover:bg-[#FDE047]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Case Study
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className={`overflow-hidden rounded-xl border bg-[#181818] ${
              item.visible ? 'border-[#2A2A2A]' : 'border-dashed border-[#3A3A3A] opacity-60'
            }`}
          >
            <img
              src={resolveMediaUrl(item.imageUrl, mediaUrl('luxDesignBranding'))}
              alt={item.title}
              className="aspect-[16/9] w-full object-cover"
            />
            <div className="p-3.5 text-xs">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#D4AF37]">
                {item.category} · {item.turnaround}
              </p>
              <p className="mt-1 font-bold text-white">{item.title}</p>
              <p className="mt-1 line-clamp-2 text-[11px] text-[#A3A3A3]">{item.summary}</p>
              <div className="mt-3 flex items-center justify-between border-t border-[#2A2A2A] pt-2.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void moveItem(idx, -1)}
                    aria-label="Move up"
                    className="rounded border border-[#2A2A2A] p-1 text-[#A3A3A3] hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => void moveItem(idx, 1)}
                    aria-label="Move down"
                    className="rounded border border-[#2A2A2A] p-1 text-[#A3A3A3] hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void toggleVisible(item)}
                    aria-label={item.visible ? 'Hide item' : 'Show item'}
                    className="rounded border border-[#2A2A2A] p-1 text-[#F5D76E]"
                  >
                    {item.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="rounded border border-[#2A2A2A] p-1 text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
