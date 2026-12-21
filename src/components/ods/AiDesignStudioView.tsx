import { filesDropProps } from '../../utils/fileDrop';
import { copyToClipboard } from '../../utils/device';
import { ArrowRight, Check, Copy, Download, Sparkles, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { apiRequest, formatNgn, uploadRealFile } from '../../services/apiClient';
import type { AppRoute, DesignBriefResult, PublicUser, ServiceItem } from '../../types';
import { downloadDocumentPdf } from '../../utils/pdf';

interface AiDesignStudioViewProps {
  services: ServiceItem[];
  user: PublicUser | null;
  onNavigate: (route: AppRoute) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function AiDesignStudioView({
  services,
  user,
  onNavigate,
  onNotify,
}: AiDesignStudioViewProps) {
  const designServices = services.filter((s) => s.category === 'design');
  const [serviceId, setServiceId] = useState(designServices[0]?.id ?? '');
  const selected = designServices.find((s) => s.id === serviceId) ?? designServices[0];

  const [eventTitle, setEventTitle] = useState('');
  const [category, setCategory] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [location, setLocation] = useState('');
  const [contact, setContact] = useState('');
  const [promoText, setPromoText] = useState('');
  const [colours, setColours] = useState('');
  const [dimensions, setDimensions] = useState('1080 × 1350 px (Social) + A4 Print PDF');
  const [notes, setNotes] = useState('');
  const [refinementNote, setRefinementNote] = useState('');
  const [files, setFiles] = useState<
    Array<{ fileId?: string; name: string; mimeType: string; sizeBytes: number }>
  >([]);
  const [uploading, setUploading] = useState(false);

  const [loadingBrief, setLoadingBrief] = useState(false);
  const [brief, setBrief] = useState<DesignBriefResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isFlyer = selected?.slug === 'event-flyers';

  const buildFields = () => ({
    title: eventTitle,
    category,
    dateTime,
    location,
    contact,
    promotionalCopy: promoText,
    preferredColours: colours,
    dimensions,
    additionalInstructions: notes,
  });

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    void handleFiles(Array.from(e.target.files ?? []));
  };

  const handleFiles = async (incoming: File[]) => {
    const picked = incoming.slice(0, 6);
    if (picked.length === 0) return;
    if (!user) {
      setFiles(
        picked.map((f) => ({
          name: f.name,
          mimeType: f.type || 'application/octet-stream',
          sizeBytes: f.size,
        }))
      );
      onNotify('Sign in before ordering to persist uploaded assets.', 'info');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const next: typeof files = [];
      for (const f of picked) {
        const stored = await uploadRealFile(f, { kind: 'customer_upload' });
        next.push({
          fileId: stored.id,
          name: stored.name,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
        });
      }
      setFiles((prev) => [...prev, ...next].slice(0, 6));
      onNotify(`${next.length} reference file(s) uploaded`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateBrief = async (extraRefinement?: string) => {
    if (!selected) return;
    setLoadingBrief(true);
    setError(null);
    try {
      const res = await apiRequest<{ brief: DesignBriefResult }>('/api/ai/brief', {
        method: 'POST',
        body: JSON.stringify({
          serviceTitle: selected.title,
          fields: buildFields(),
          refinementNote: extraRefinement?.trim() || undefined,
        }),
      });
      setBrief(res.brief);
      onNotify(extraRefinement ? 'Design brief refined' : 'AI design brief ready', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate design brief.');
    } finally {
      setLoadingBrief(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      const ok = await copyToClipboard(text);
      onNotify(ok ? `${label} copied` : 'Unable to copy to clipboard', ok ? 'success' : 'error');
    } catch {
      onNotify('Unable to copy to clipboard', 'error');
    }
  };

  const handleExportPdf = async () => {
    if (!brief || !selected) return;
    const sections = [
      `SUMMARY\n${brief.summary}`,
      `HEADLINE OPTIONS\n${brief.headlineSuggestions.map((h) => `• ${h}`).join('\n')}`,
      `COLOUR DIRECTION\n${brief.colorDirection}`,
      brief.colorPalette?.length
        ? `COLOUR SWATCHES\n${brief.colorPalette.map((p) => `• ${p.name} (${p.hex}) — ${p.usage}`).join('\n')}`
        : '',
      `TYPOGRAPHY\n${brief.typographyDirection}`,
      `LAYOUT NOTES\n${brief.layoutNotes.map((n) => `• ${n}`).join('\n')}`,
      brief.captionVariations?.length
        ? `SOCIAL CAPTION VARIATIONS\n${brief.captionVariations.map((c, i) => `${i + 1}. ${c}`).join('\n\n')}`
        : '',
      `DELIVERABLE CHECKLIST\n${brief.deliverableChecklist.map((d) => `□ ${d}`).join('\n')}`,
      brief.missingDetails.length
        ? `RECOMMENDED DETAILS TO CONFIRM\n${brief.missingDetails.map((m) => `• ${m}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    await downloadDocumentPdf({
      title: `${eventTitle || selected.title} — Creative Brief`,
      category: selected.title,
      body: sections,
      disclaimer:
        'AI-structured creative brief prepared to guide Oriental Digital Services human design production.',
    });
    onNotify('Creative brief PDF downloaded', 'success');
  };

  const handleSubmitOrder = async () => {
    if (!selected) return;
    if (!user) {
      onNotify('Sign in to submit your design order.', 'info');
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: { reference: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: selected.id,
          details: buildFields(),
          aiOutput: brief ? JSON.stringify(brief, null, 2) : undefined,
          attachments: files,
        }),
      });
      setOrderRef(res.order.reference);
      onNotify(`Order ${res.order.reference} created`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-12">
      <div className="max-w-2xl">
        <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
          <Sparkles className="h-3.5 w-3.5 text-white" />
          AI Design Studio
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.4rem,4.5vw,3.9rem)] font-normal leading-[1.05] text-white">
          Structure your creative <span className="italic">brief</span> before production.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
          Supply your event or brand details and our assistant organizes copy hierarchy, colour swatches, wireframe zones, social captions, and missing-item checks ready for studio design.
        </p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        {/* Form Column */}
        <div className="space-y-5 border border-[#2A2A2A] bg-[#121212] p-6 sm:p-8 lg:col-span-7">
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Select design service</label>
            <select
              value={serviceId}
              onChange={(e) => {
                setServiceId(e.target.value);
                setBrief(null);
                setOrderRef(null);
              }}
              className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm font-medium text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              {designServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} — {formatNgn(s.priceNgn)} ({s.turnaround})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                {isFlyer ? 'Event title' : 'Project / Brand name'}
              </label>
              <input
                type="text"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder={isFlyer ? 'Lagos Founders Summit 2027' : 'Apex Logistics Ltd'}
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                {isFlyer ? 'Event category' : 'Industry / Sector'}
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={isFlyer ? 'Business Conference' : 'Freight & Supply Chain'}
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                {isFlyer ? 'Event date & time' : 'Target deadline'}
              </label>
              <input
                type="text"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                placeholder={isFlyer ? 'Saturday, 15 May · 10:00 AM' : 'Within 48 hours'}
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                {isFlyer ? 'Event location / venue' : 'Location / Address'}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Victoria Island, Lagos"
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Contact information</label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Phone, email, or website"
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Preferred colours</label>
              <input
                type="text"
                value={colours}
                onChange={(e) => setColours(e.target.value)}
                placeholder="Deep navy, white, subtle gold"
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Promotional text / key copy</label>
            <textarea
              rows={3}
              value={promoText}
              onChange={(e) => setPromoText(e.target.value)}
              placeholder="Speakers, headline offer, registration CTA, tagline, or card fields..."
              className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Design dimensions</label>
              <input
                type="text"
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Logo / reference images</label>
              <label {...filesDropProps((list) => void handleFiles(list), 'image/jpeg,image/png,image/webp,application/pdf', uploading)} className="mt-1.5 flex cursor-pointer items-center gap-2 border border-dashed border-[#3A3A3A] bg-[#0A0A0A] px-3.5 py-2.5 text-xs text-[#A3A3A3] hover:border-[#D4AF37]/60 hover:text-white">
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {uploading
                    ? 'Uploading...'
                    : files.length > 0
                      ? `${files.length} file(s) attached`
                      : 'Attach logos or references'}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    void handleUpload(e);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {files.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {files.map((f, idx) => (
                <span
                  key={`${f.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 border border-[#2A2A2A] bg-[#0A0A0A] px-2.5 py-1 text-xs text-white"
                >
                  {f.name}
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove ${f.name}`}
                    className="text-[#A3A3A3] hover:text-rose-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Additional instructions</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
            />
          </div>

          {error && <div className="border border-rose-500/40 bg-[#220D10] px-4 py-3 text-xs text-rose-200">{error}</div>}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void handleGenerateBrief()}
              disabled={loadingBrief || !eventTitle.trim()}
              className="inline-flex items-center gap-2 border border-[#FACC15] bg-[#FACC15] px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingBrief ? 'Organizing brief...' : 'Generate AI Design Brief'}
            </button>

            <button
              type="button"
              onClick={() => void handleSubmitOrder()}
              disabled={submitting || uploading || !selected}
              className="inline-flex items-center gap-2 border border-[#3A3A3A] bg-[#121212] px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white transition hover:border-[#D4AF37]/60 disabled:opacity-45"
            >
              {submitting ? 'Submitting...' : `Order now · ${selected ? formatNgn(selected.priceNgn) : ''}`}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* AI Output Preview */}
        <div className="lg:col-span-5">
          <div className="border border-[#D4AF37]/60 bg-[#181818] p-7 text-white sm:p-8">
            <div className="flex items-center justify-between gap-2 border-b border-white/12 pb-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8A8A8A]">
                Creative Brief Preview
              </p>
              {brief && !orderRef && (
                <button
                  type="button"
                  onClick={() => void handleExportPdf()}
                  className="inline-flex items-center gap-1.5 border border-white/25 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#0A0A0A] transition hover:bg-[#FACC15] hover:border-[#D4AF37] hover:text-[#0A0A0A]"
                >
                  <Download className="h-3 w-3" />
                  Export PDF
                </button>
              )}
            </div>

            {orderRef ? (
              <div className="mt-6 space-y-4">
                <div className="flex h-10 w-10 items-center justify-center border border-emerald-400/40 bg-[#0A1F14]0/15 text-emerald-300">
                  <Check className="h-5 w-5" />
                </div>
                <h2 className="font-display text-3xl font-normal">Order submitted</h2>
                <p className="font-mono text-sm text-white">{orderRef}</p>
                <p className="text-xs leading-relaxed text-[#8A8A8A]">
                  Your structured brief and attached files are now saved inside your Customer Dashboard for studio review and revisions.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="bg-[#0A0A0A] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white"
                >
                  Track in Dashboard
                </button>
              </div>
            ) : !brief ? (
              <div className="py-12">
                <p className="text-base font-semibold text-white">Ready to organize your design inputs.</p>
                <p className="mt-2 text-sm leading-relaxed text-white/65">
                  Enter a project or event title on the left, then click Generate AI Design Brief to receive headline suggestions, colour swatches, wireframe zones, caption variations, and missing-detail alerts.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-5 text-sm">
                <div>
                  <p className="text-xs font-semibold text-white/55">Direction Summary</p>
                  <p className="mt-1 leading-relaxed text-white/90">{brief.summary}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-white/55">Headline Options</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-white/85">
                    {brief.headlineSuggestions.map((h) => (
                      <li key={h} className="flex items-start justify-between gap-2">
                        <span>· {h}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(h, 'Headline')}
                          aria-label="Copy headline"
                          className="shrink-0 text-white/40 hover:text-white"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {brief.colorPalette && brief.colorPalette.length > 0 && (
                  <div className="border-t border-white/10 pt-4">
                    <p className="text-xs font-semibold text-white/55">Recommended Palette</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {brief.colorPalette.map((sw) => (
                        <button
                          key={`${sw.name}-${sw.hex}`}
                          type="button"
                          onClick={() => void handleCopy(sw.hex, sw.name)}
                          className="flex items-center gap-2 rounded border border-white/10 bg-[#121212]/5 p-2 text-left transition hover:bg-white/10"
                        >
                          <span
                            className="h-6 w-6 shrink-0 rounded border border-white/20"
                            style={{ backgroundColor: /^#[0-9a-fA-F]{3,8}$/.test(sw.hex) ? sw.hex : '#D4AF37' }}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold text-white">{sw.name}</p>
                            <p className="font-mono text-[10px] text-white/60">{sw.hex}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-white/55">Colours</p>
                    <p className="mt-1 text-xs text-white/80">{brief.colorDirection}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-white/55">Typography</p>
                    <p className="mt-1 text-xs text-white/80">{brief.typographyDirection}</p>
                  </div>
                </div>

                {brief.layoutZones && brief.layoutZones.length > 0 && (
                  <div className="border-t border-white/10 pt-4">
                    <p className="text-xs font-semibold text-white/55">Schematic Layout Zones</p>
                    <div className="mt-2 space-y-1.5 rounded border border-dashed border-white/20 bg-[#121212]/5 p-3">
                      {brief.layoutZones.map((lz, i) => (
                        <div key={`${lz.zone}-${i}`} className="rounded bg-[#121212]/10 px-2.5 py-1.5 text-[11px]">
                          <span className="font-mono uppercase text-slate-100">{lz.zone}: </span>
                          <span className="text-white/85">{lz.content}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-white/55">Layout Notes</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-white/80">
                    {brief.layoutNotes.map((n) => (
                      <li key={n}>· {n}</li>
                    ))}
                  </ul>
                </div>

                {brief.captionVariations && brief.captionVariations.length > 0 && (
                  <div className="border-t border-white/10 pt-4">
                    <p className="text-xs font-semibold text-white/55">Social Caption Variations</p>
                    <div className="mt-2 space-y-2">
                      {brief.captionVariations.map((cap, idx) => (
                        <div
                          key={idx}
                          className="rounded border border-white/10 bg-[#121212]/5 p-2.5 text-xs text-white/85"
                        >
                          <p className="leading-relaxed">{cap}</p>
                          <button
                            type="button"
                            onClick={() => void handleCopy(cap, 'Caption')}
                            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-100 hover:underline"
                          >
                            <Copy className="h-3 w-3" />
                            Copy caption
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {brief.missingDetails.length > 0 && (
                  <div className="rounded-md bg-[#121212]/10 p-3.5 text-xs">
                    <p className="font-semibold text-slate-100">Recommended details to add</p>
                    <ul className="mt-1 space-y-0.5 text-white/80">
                      {brief.missingDetails.map((m) => (
                        <li key={m}>· {m}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Refinement input */}
                <div className="border-t border-white/10 pt-4">
                  <label className="block text-[11px] font-semibold text-white/70">
                    Refine this brief
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={refinementNote}
                      onChange={(e) => setRefinementNote(e.target.value)}
                      placeholder="e.g., Make tone more executive & minimal..."
                      className="min-w-0 flex-1 border border-white/20 bg-[#121212]/5 px-3 py-2 text-xs text-white placeholder:text-slate-200/40 focus:border-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={loadingBrief || !refinementNote.trim()}
                      onClick={() => {
                        void handleGenerateBrief(refinementNote);
                        setRefinementNote('');
                      }}
                      className="shrink-0 bg-[#0A0A0A] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-white hover:bg-[#E4E4E2] disabled:opacity-45"
                    >
                      Refine
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
