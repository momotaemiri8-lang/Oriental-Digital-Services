import { copyToClipboard } from '../../utils/device';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  MessageCircle,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { apiRequest, buildWhatsAppUrl, formatNgn, uploadRealFile } from '../../services/apiClient';
import type {
  AppRoute,
  PublicUser,
  ServiceCategory,
  ServiceItem,
  SiteConfig,
} from '../../types';
import { Breadcrumbs } from './Breadcrumbs';

interface ServicesViewProps {
  services: ServiceItem[];
  initialCategory: ServiceCategory | 'all';
  onNavigate: (
    route: AppRoute,
    options?: { category?: ServiceCategory | 'all'; serviceSlug?: string }
  ) => void;
}

const CATEGORIES: Array<{ key: ServiceCategory | 'all'; label: string }> = [
  { key: 'all', label: 'All Services' },
  { key: 'design', label: 'Design & Branding' },
  { key: 'photo', label: 'Photo Editing' },
  { key: 'document', label: 'Document Prep' },
  { key: 'travel', label: 'Travel & Flights' },
];

type SortOption = 'featured' | 'price_asc' | 'price_desc';

export function ServicesCatalogueView({
  services,
  initialCategory,
  onNavigate,
}: ServicesViewProps) {
  const [category, setCategory] = useState<ServiceCategory | 'all'>(initialCategory);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = services.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (!q) return true;
      return `${s.title} ${s.shortDescription} ${s.category}`.toLowerCase().includes(q);
    });
    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.priceNgn - b.priceNgn);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.priceNgn - a.priceNgn);
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [services, category, search, sortBy]);

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: 'Services' }]} onNavigate={(r, o) => onNavigate(r, o)} />

      <div className="max-w-2xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
          Published Index
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.5rem,5vw,4.2rem)] font-normal leading-[1.04] text-white">
          Digital &amp; business <span className="italic">services</span>.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
          Every published service includes structured submission forms, turnaround estimates, private file uploads, and live order tracking inside your dashboard.
        </p>
      </div>

      {/* Filters & Sort */}
      <div className="mt-10 flex flex-col justify-between gap-5 border-b border-[#2A2A2A] pb-5 lg:flex-row lg:items-end">
        <div className="flex flex-wrap gap-6">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`shrink-0 whitespace-nowrap border-b-2 pb-2 text-xs font-medium uppercase tracking-[0.12em] transition ${
                category === c.key
                  ? 'border-[#D4AF37]/60 text-white'
                  : 'border-transparent text-[#A3A3A3] hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A3A3A3]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search services..."
              aria-label="Search services"
              className="w-full border border-[#2A2A2A] bg-[#121212] py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#A3A3A3] focus:border-[#D4AF37]/60 focus:outline-none"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Sort services"
            className="border border-[#2A2A2A] bg-[#121212] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-white focus:border-[#D4AF37]/60 focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low → High</option>
            <option value="price_desc">Price: High → Low</option>
          </select>
        </div>
      </div>

      {/* Hairline Catalogue Grid */}
      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((srv, idx) => (
          <div
            key={srv.id}
            className="group flex flex-col justify-between border border-[#2A2A2A] bg-[#121212] p-7 transition-colors duration-200 hover:border-[#D4AF37]/60"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3] tabular-nums">
                {String(idx + 1).padStart(2, '0')} · {srv.category} · {srv.turnaround}
              </p>
              <h2 className="mt-3 font-display text-xl font-medium tracking-[-0.02em] text-white">
                {srv.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#A3A3A3]">
                {srv.shortDescription}
              </p>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-[#2A2A2A] pt-4">
              <div>
                <span className="font-mono text-sm font-medium tabular-nums text-[#F5D76E]">
                  {formatNgn(
                    srv.discountPercent && srv.discountPercent > 0
                      ? Math.round(srv.priceNgn * (1 - srv.discountPercent / 100))
                      : srv.priceNgn
                  )}
                </span>
                {srv.discountPercent && srv.discountPercent > 0 && (
                  <span className="ml-2 font-mono text-[11px] text-[#737373] line-through tabular-nums">
                    {formatNgn(srv.priceNgn)}
                  </span>
                )}
                {(srv.expressFeeNgn ?? 0) > 0 && (
                  <p className="text-[10px] text-[#D4AF37]">
                    Express +{formatNgn(srv.expressFeeNgn!)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('service-detail', { serviceSlug: srv.slug })}
                className="bd-link-underline inline-flex items-center gap-1 py-0.5 text-xs font-medium uppercase tracking-[0.1em] text-white"
              >
                Configure
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="mt-10 border border-[#2A2A2A] bg-[#121212] p-14 text-center text-sm text-[#A3A3A3]">
          No published services match that filter.
        </div>
      )}
    </div>
  );
}

interface ServiceDetailViewProps {
  service: ServiceItem;
  allServices?: ServiceItem[];
  siteConfig: SiteConfig;
  user: PublicUser | null;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ServiceCategory | 'all'; serviceSlug?: string }
  ) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface UploadedRef {
  fileId?: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export function ServiceDetailView({
  service,
  allServices = [],
  siteConfig,
  user,
  onNavigate,
  onNotify,
}: ServiceDetailViewProps) {
  const [formState, setFormState] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedRef[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    `Hello ${siteConfig.companyName}, I have a question about "${service.title}".`
  );

  const related = useMemo(
    () =>
      allServices
        .filter((s) => s.id !== service.id && s.category === service.category)
        .slice(0, 3),
    [allServices, service]
  );

  const aiStudioTarget: AppRoute | null =
    service.category === 'design'
      ? 'ai-design'
      : service.category === 'photo'
        ? 'photo-centre'
        : service.category === 'document'
          ? 'document-centre'
          : service.category === 'travel'
            ? 'travel'
            : null;

  const handleCopyShareLink = async () => {
    try {
      const ok = await copyToClipboard(window.location.href);
      onNotify(
        ok ? 'Service link copied' : 'Copy failed — please copy the address bar URL',
        ok ? 'success' : 'error'
      );
    } catch {
      onNotify('Copy failed — please copy the address bar URL', 'error');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).slice(0, 6);
    if (picked.length === 0) return;
    if (!user) {
      onNotify('Please sign in first to upload files securely.', 'info');
      setUploadedFiles(
        picked.map((f) => ({
          name: f.name,
          mimeType: f.type || 'application/octet-stream',
          sizeBytes: f.size,
        }))
      );
      return;
    }
    setUploadingFiles(true);
    setError(null);
    try {
      const results: UploadedRef[] = [];
      for (const file of picked) {
        const stored = await uploadRealFile(file, { kind: 'customer_upload' });
        results.push({
          fileId: stored.id,
          name: stored.name,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
        });
      }
      setUploadedFiles((prev) => [...prev, ...results].slice(0, 6));
      onNotify(`${results.length} file(s) uploaded`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploadingFiles(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNotify('Please sign in or register to submit an order.', 'info');
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const details: Record<string, string> = { ...formState, notes };
      const res = await apiRequest<{ order: { reference: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: service.id,
          details,
          attachments: uploadedFiles,
        }),
      });
      setSubmittedRef(res.order.reference);
      onNotify(`Order ${res.order.reference} submitted`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs
          items={[
            { label: 'Services', route: 'services', category: service.category },
            { label: service.title },
          ]}
          onNavigate={(r, o) => onNavigate(r, o)}
        />
        <button
          type="button"
          onClick={() => void handleCopyShareLink()}
          className="inline-flex items-center gap-1.5 border border-[#2A2A2A] bg-[#121212] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-white transition hover:border-[#D4AF37]/60"
        >
          <Copy className="h-3 w-3" />
          Copy link
        </button>
      </div>

      <button
        type="button"
        onClick={() => onNavigate('services', { category: service.category })}
        className="mt-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3] transition hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to {service.category}
      </button>

      <div className="mt-8 grid gap-12 lg:grid-cols-12">
        {/* Service Summary */}
        <div className="lg:col-span-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#A3A3A3]">
            {service.category}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.2rem,4vw,3.4rem)] font-normal leading-[1.06] text-white">
            {service.title}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">{service.fullDescription}</p>

          <div className="mt-8 flex items-baseline justify-between border-y border-[#2A2A2A] py-5">
            <div>
              <span className="font-mono text-2xl font-medium tabular-nums text-[#F5D76E]">
                {formatNgn(
                  service.discountPercent && service.discountPercent > 0
                    ? Math.round(service.priceNgn * (1 - service.discountPercent / 100))
                    : service.priceNgn
                )}
              </span>
              {service.discountPercent && service.discountPercent > 0 && (
                <span className="ml-2 font-mono text-sm text-[#737373] line-through tabular-nums">
                  {formatNgn(service.priceNgn)}
                </span>
              )}
              {(service.expressFeeNgn ?? 0) > 0 && (
                <p className="mt-1 text-xs text-[#D4AF37]">
                  Express priority add-on: +{formatNgn(service.expressFeeNgn!)}
                </p>
              )}
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
              {service.turnaround}
            </span>
          </div>

          {service.deliverables.length > 0 && (
            <div className="mt-7">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3A3A3]">
                Included deliverables
              </p>
              <ul className="mt-4 space-y-2.5">
                {service.deliverables.map((d) => (
                  <li key={d} className="flex items-start gap-2.5 text-sm text-[#D4D4D4]">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {service.complianceNote && (
            <div className="mt-7 flex items-start gap-2.5 border border-[#D4AF37]/40 bg-[#1C1608] p-4 text-xs leading-relaxed text-[#F5D76E]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D76E]" />
              <span>{service.complianceNote}</span>
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            {aiStudioTarget && (
              <button
                type="button"
                onClick={() => onNavigate(aiStudioTarget)}
                className="inline-flex items-center gap-1.5 border border-[#3A3A3A] bg-[#121212] px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-white transition hover:border-[#D4AF37]/60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Draft with AI studio
              </button>
            )}
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-2 py-2 text-xs font-medium text-[#4ADE80] hover:underline"
            >
              <MessageCircle className="h-4 w-4" />
              Ask on WhatsApp
            </a>
          </div>
        </div>

        {/* Order Form */}
        <div className="lg:col-span-7">
          <div className="border border-[#2A2A2A] bg-[#121212] p-7 sm:p-10">
            {submittedRef ? (
              <div className="py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#FACC15] bg-[#FACC15] text-[#0A0A0A]">
                  <Check className="h-5 w-5" />
                </div>
                <h2 className="mt-5 font-display text-3xl font-normal text-white">
                  Order submitted
                </h2>
                <p className="mt-2 font-mono text-sm text-white">{submittedRef}</p>
                <p className="mx-auto mt-3 max-w-md text-sm text-[#A3A3A3]">
                  Your request and invoice are ready inside your Customer Dashboard for payment confirmation and revision tracking.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="border border-[#FACC15] bg-[#FACC15] px-6 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A]"
                  >
                    Open dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRef(null);
                      setUploadedFiles([]);
                      setFormState({});
                      setNotes('');
                    }}
                    className="border border-[#3A3A3A] px-6 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white"
                  >
                    Submit another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <h2 className="font-display text-3xl font-normal text-white">
                    Project intake form
                  </h2>
                  <p className="mt-1 text-xs text-[#A3A3A3]">
                    Provide exact details so our desk can deliver cleanly without unnecessary delay.
                  </p>
                </div>

                {service.requiredFields.map((fieldLabel) => (
                  <div key={fieldLabel}>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                      {fieldLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={formState[fieldLabel] ?? ''}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, [fieldLabel]: e.target.value }))
                      }
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
                    />
                  </div>
                ))}

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                    Additional instructions &amp; dimensions
                  </label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Share brand tone, target deadline, preferred sizes, or reference links..."
                    className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                    Reference files (JPEG, PNG, WebP, PDF · max 8MB each)
                  </label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 border border-dashed border-[#3A3A3A] bg-[#0A0A0A] px-4 py-5 text-xs text-[#A3A3A3] transition hover:border-[#D4AF37]/60 hover:text-white">
                    <Upload className="h-4 w-4" />
                    <span>
                      {uploadingFiles
                        ? 'Uploading files securely...'
                        : 'Select images, PDFs, or brand assets'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={uploadingFiles}
                      className="hidden"
                      onChange={(e) => void handleFileChange(e)}
                    />
                  </label>
                  {uploadedFiles.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {uploadedFiles.map((f, idx) => (
                        <li
                          key={`${f.name}-${idx}`}
                          className="flex items-center justify-between border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-white">
                            {f.name}{' '}
                            <span className="font-mono text-[#A3A3A3]">
                              ({Math.round(f.sizeBytes / 1024)} KB
                              {f.fileId ? ' · stored' : ' · pending sign-in'})
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${f.name}`}
                            onClick={() =>
                              setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="ml-2 text-[#A3A3A3] hover:text-rose-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {error && (
                  <div className="border border-rose-500/40 bg-[#220D10] px-4 py-3 text-xs text-rose-200">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || uploadingFiles}
                  className="w-full border border-[#FACC15] bg-[#FACC15] px-6 py-3.5 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-45"
                >
                  {submitting
                    ? 'Submitting request...'
                    : user
                      ? `Submit order · ${formatNgn(service.priceNgn)}`
                      : 'Sign in to submit order'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Related Services */}
      {related.length > 0 && (
        <div className="mt-20 border-t border-[#2A2A2A] pt-10">
          <h2 className="font-display text-3xl font-normal text-white">
            Related disciplines
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {related.map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => onNavigate('service-detail', { serviceSlug: srv.slug })}
                className="flex flex-col justify-between border border-[#2A2A2A] bg-[#121212] p-6 text-left transition hover:border-[#D4AF37]/60"
              >
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                    {srv.category} · {srv.turnaround}
                  </p>
                  <h3 className="mt-2 font-display text-base font-medium text-white">
                    {srv.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#A3A3A3]">
                    {srv.shortDescription}
                  </p>
                </div>
                <p className="mt-5 font-mono text-xs font-medium tabular-nums text-white">
                  {formatNgn(srv.priceNgn)}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
