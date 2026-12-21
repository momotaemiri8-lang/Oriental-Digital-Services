import { ArrowUpRight, Check, ChevronDown, MessageCircle, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { mediaUrl, resolveMediaUrl } from '../../assets/media';
import { apiRequest, buildWhatsAppUrl, formatNgn } from '../../services/apiClient';
import type {
  AppRoute,
  FaqItem,
  PortfolioItem,
  ServiceCategory,
  ServiceItem,
  SiteConfig,
} from '../../types';
import { Breadcrumbs } from './Breadcrumbs';
import { Reveal } from './EditorialMotion';

interface PortfolioCase {
  num: string;
  title: string;
  category: string;
  turnaround: string;
  image: string;
  summary: string;
  action: () => void;
}

export function PortfolioView({
  portfolioItems,
  onNavigate,
}: {
  portfolioItems?: PortfolioItem[];
  onNavigate: (r: AppRoute, o?: { category?: ServiceCategory | 'all' }) => void;
}) {
  const [filter, setFilter] = useState<string>('All');
  const [lightbox, setLightbox] = useState<PortfolioCase | null>(null);

  const cases: PortfolioCase[] =
    portfolioItems && portfolioItems.length > 0
      ? portfolioItems
          .filter((item) => item.visible)
          .map((item, idx) => ({
            num: String(idx + 1).padStart(2, '0'),
            title: item.title,
            category: item.category,
            turnaround: item.turnaround,
            image: resolveMediaUrl(item.imageUrl, mediaUrl('luxDesignBranding')),
            summary: item.summary,
            action: () =>
              item.targetRoute === 'services'
                ? onNavigate('services', { category: item.targetCategory ?? 'all' })
                : onNavigate(item.targetRoute),
          }))
      : [
          {
            num: '01',
            title: 'Event Flyers & Campaign Prints',
            category: 'Graphic Design',
            turnaround: '24–48h',
            image: mediaUrl('luxDesignBranding'),
            summary:
              'Exhibition-grade posters, event flyers, and promotional graphics composed with strict typographic balance for digital and print distribution.',
            action: () => onNavigate('services', { category: 'design' }),
          },
          {
            num: '02',
            title: 'Studio Photo Editing & Retouching',
            category: 'Photo Editing Centre',
            turnaround: '12–24h',
            image: mediaUrl('luxPhotoEditing'),
            summary:
              'Fine-art grading, background cleanup, and compliant ID photo framing preserving genuine likeness.',
            action: () => onNavigate('photo-centre'),
          },
          {
            num: '03',
            title: 'Document Prep & Executive Packs',
            category: 'Document Preparation',
            turnaround: 'Same Day – 48h',
            image: mediaUrl('luxDocumentPrep'),
            summary:
              'Cleanly typeset draft agreements, business letters, and application readiness checklists.',
            action: () => onNavigate('document-centre'),
          },
          {
            num: '04',
            title: 'Shipping & Customs Documentation',
            category: 'Shipping & Customs',
            turnaround: '24–48h',
            image: mediaUrl('luxShippingCustoms'),
            summary:
              'Organized commercial invoices, packing lists, and clearance packs for authorized freight review.',
            action: () => onNavigate('services', { category: 'document' }),
          },
          {
            num: '05',
            title: 'Travel & Assisted Flight Desk',
            category: 'Travel & Flights',
            turnaround: 'Guided Quote',
            image: mediaUrl('luxTravelFlights'),
            summary:
              'Structured domestic and international itinerary requests booked solely through authorized partners.',
            action: () => onNavigate('travel'),
          },
        ];

  const categories = ['All', ...Array.from(new Set(cases.map((c) => c.category)))];
  const visible = filter === 'All' ? cases : cases.filter((c) => c.category === filter);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [lightbox]);

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: 'Selected Work' }]} onNavigate={onNavigate} />
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">Archive</p>
      <h1 className="mt-3 font-display text-[clamp(2.5rem,5vw,4.2rem)] font-normal leading-[1.04] text-white">
        Selected work &amp; <span className="italic">disciplines</span>.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#A3A3A3]">
        Representative visual systems illustrating our studio approach across print, brand identity, photography, and document preparation.
      </p>

      <div className="mt-10 flex flex-wrap gap-6 border-b border-[#2A2A2A]">
        {categories.map((cat) => {
          const active = filter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`border-b-2 pb-3 text-xs font-medium uppercase tracking-[0.12em] transition ${
                active
                  ? 'border-[#D4AF37]/60 text-white'
                  : 'border-transparent text-[#A3A3A3] hover:text-white'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div className="mt-12 grid gap-x-10 gap-y-14 md:grid-cols-2">
        {visible.map((item, idx) => (
          <Reveal key={item.num} delay={(idx % 2) * 70}>
            <article className="group">
              <button
                type="button"
                onClick={() => setLightbox(item)}
                className="block w-full overflow-hidden border border-[#2A2A2A] bg-[#121212] text-left"
                aria-label={`Preview ${item.title}`}
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#181818]">
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                  />
                </div>
              </button>
              <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-[#2A2A2A] pt-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                    {item.num} · {item.category} · {item.turnaround}
                  </p>
                  <h2 className="mt-1.5 font-display text-xl font-medium text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#A3A3A3]">{item.summary}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={item.action}
                className="bd-link-underline mt-4 inline-flex items-center gap-1.5 py-0.5 text-xs font-medium uppercase tracking-[0.1em] text-white"
              >
                Request similar work
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </article>
          </Reveal>
        ))}
      </div>

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4 sm:p-8 backdrop-blur-sm animate-enter"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="grid w-full max-w-5xl overflow-hidden bg-[#0A0A0A] md:grid-cols-12"
          >
            <div className="bg-[#181818] md:col-span-7">
              <img
                src={lightbox.image}
                alt={lightbox.title}
                className="h-full max-h-[75vh] w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between p-7 sm:p-10 md:col-span-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3A3A3]">
                    Plate {lightbox.num} · {lightbox.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLightbox(null)}
                    aria-label="Close preview"
                    className="flex h-8 w-8 items-center justify-center border border-[#2A2A2A] text-white hover:border-[#D4AF37]/60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <h3 className="mt-6 font-display text-3xl font-normal text-white">
                  {lightbox.title}
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">{lightbox.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const fn = lightbox.action;
                  setLightbox(null);
                  fn();
                }}
                className="mt-8 inline-flex w-full items-center justify-center gap-2 bg-[#FACC15] px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#FDE047]"
              >
                Order this discipline
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PricingView({
  services,
  siteConfig,
  onNavigate,
}: {
  services: ServiceItem[];
  siteConfig?: SiteConfig;
  onNavigate: (r: AppRoute, o?: { serviceSlug?: string }) => void;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const getEffectivePrice = (s: ServiceItem) =>
    s.discountPercent && s.discountPercent > 0
      ? Math.round(s.priceNgn * (1 - s.discountPercent / 100))
      : s.priceNgn;

  const estimateTotal = useMemo(
    () =>
      services
        .filter((s) => selectedIds.includes(s.id))
        .reduce((sum, s) => sum + getEffectivePrice(s), 0),
    [services, selectedIds]
  );

  const selectedNames = services.filter((s) => selectedIds.includes(s.id)).map((s) => s.title);
  const waQuoteHref = buildWhatsAppUrl(
    siteConfig?.whatsappNumber || '2347068128334',
    `Hello Oriental Digital Services, I'd like a project quote for: ${selectedNames.join(', ')} (Est. ${formatNgn(estimateTotal)}).`
  );

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 lg:px-12">
      <Breadcrumbs items={[{ label: 'Pricing' }]} onNavigate={(r) => onNavigate(r)} />
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">Rate Card</p>
      <h1 className="mt-3 font-display text-[clamp(2.5rem,5vw,4.2rem)] font-normal leading-[1.04] text-white">
        Transparent <span className="italic">base rates</span>.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#A3A3A3]">
        Published fees in Nigerian Naira (NGN). Select any combination of services to calculate an immediate bundle estimate.
      </p>

      {selectedIds.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-[#D4AF37]/60 bg-[#181818] px-6 py-5 text-white">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#8A8A8A]">
              Bundle estimate ({selectedIds.length} service{selectedIds.length > 1 ? 's' : ''})
            </p>
            <p className="mt-1 font-mono text-2xl font-medium tabular-nums">
              {formatNgn(estimateTotal)}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="border border-white/30 px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] text-white hover:border-white"
            >
              Clear
            </button>
            <a
              href={waQuoteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[#16A34A] px-5 py-2 text-xs font-medium uppercase tracking-[0.1em] text-white hover:bg-[#15803D]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Request bundle quote
            </a>
          </div>
        </div>
      )}

      <div className="mt-10 overflow-x-auto border-y border-[#2A2A2A] bg-[#121212]">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#2A2A2A] font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]">
              <th className="w-12 px-4 py-4">Est.</th>
              <th className="px-4 py-4">Service</th>
              <th className="px-4 py-4">Department</th>
              <th className="px-4 py-4">Turnaround</th>
              <th className="px-4 py-4 text-right">Base Fee</th>
              <th className="px-6 py-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2A2A2A]">
            {services.map((s) => {
              const eff = getEffectivePrice(s);
              const hasDisc = Boolean(s.discountPercent && s.discountPercent > 0);
              return (
                <tr key={s.id} className="transition-colors hover:bg-[#181818]">
                  <td className="px-4 py-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggle(s.id)}
                      aria-label={`Include ${s.title} in estimate`}
                      className="h-4 w-4 accent-[#FACC15]"
                    />
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-white">{s.title}</p>
                    {(hasDisc || (s.expressFeeNgn ?? 0) > 0) && (
                      <p className="mt-0.5 text-[11px] text-[#D4AF37]">
                        {hasDisc ? `${s.discountPercent}% discount` : ''}
                        {hasDisc && (s.expressFeeNgn ?? 0) > 0 ? ' · ' : ''}
                        {(s.expressFeeNgn ?? 0) > 0
                          ? `Express +${formatNgn(s.expressFeeNgn!)}`
                          : ''}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-4 capitalize text-[#A3A3A3]">{s.category}</td>
                  <td className="px-4 py-4 font-mono text-xs text-[#A3A3A3]">{s.turnaround}</td>
                  <td className="px-4 py-4 text-right font-mono font-medium tabular-nums text-[#F5D76E]">
                    <div>{formatNgn(eff)}</div>
                    {hasDisc && (
                      <div className="text-[11px] text-[#737373] line-through">
                        {formatNgn(s.priceNgn)}
                      </div>
                    )}
                  </td>
                <td className="px-6 py-4 text-right">
                  <button
                    type="button"
                    onClick={() => onNavigate('service-detail', { serviceSlug: s.slug })}
                    className="bd-link-underline inline-flex items-center gap-1 py-0.5 text-xs font-medium uppercase tracking-[0.1em] text-white"
                  >
                    Order
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AboutView({ siteConfig }: { siteConfig: SiteConfig }) {
  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    `Hello ${siteConfig.companyName}, I would like to learn more about your services.`
  );

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-14 sm:px-8 lg:px-12">
      <div className="grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
            {siteConfig.slogan}
          </p>
          <h1 className="mt-4 font-display text-[clamp(2.5rem,5vw,4.4rem)] font-normal leading-[1.04] text-white">
            About <span className="italic">{siteConfig.companyName}</span>.
          </h1>
          <p className="mt-6 text-[15px] leading-[1.8] text-[#A3A3A3] whitespace-pre-line">
            {siteConfig.aboutText?.trim() ||
              'Oriental Digital Services brings together graphic design, visual identity systems, studio photo editing, structured document preparation, and assisted travel requests under a single disciplined digital desk. By pairing human craft with intelligent intake and drafting workflows, clients move from brief to finished delivery with complete clarity.'}
          </p>

          <div className="mt-12 grid gap-8 border-y border-[#2A2A2A] py-10 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[11px] text-[#A3A3A3]">01</p>
              <p className="mt-2 font-display text-base font-medium text-white">Design &amp; Brand</p>
              <p className="mt-2 text-xs leading-relaxed text-[#A3A3A3]">
                Print-ready flyers, corporate logos, stationery, and private workplace ID designs.
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] text-[#A3A3A3]">02</p>
              <p className="mt-2 font-display text-base font-medium text-white">Responsible AI</p>
              <p className="mt-2 text-xs leading-relaxed text-[#A3A3A3]">
                AI accelerates briefs, checklists, and drafts—never fabricating official documents.
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] text-[#A3A3A3]">03</p>
              <p className="mt-2 font-display text-base font-medium text-white">Direct Support</p>
              <p className="mt-2 text-xs leading-relaxed text-[#A3A3A3]">
                Monitor every order in your dashboard or message our human desk directly on WhatsApp.
              </p>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[#16A34A] px-6 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white transition hover:bg-[#15803D]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp +{siteConfig.whatsappNumber}
            </a>
            <a
              href={siteConfig.website}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#3A3A3A] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.1em] text-white hover:border-[#D4AF37]/60"
            >
              orientalservices.com.ng
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="border border-[#2A2A2A] bg-[#121212] p-3">
            <img
              src={resolveMediaUrl(siteConfig.heroImageUrl, mediaUrl('luxHeroStudio'))}
              alt="Oriental Digital Services studio workspace"
              className="aspect-[4/5] w-full object-cover"
            />
            <p className="pt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]">
              {siteConfig.officeLocation || 'Oriental Digital Services Studio'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SupportView({ siteConfig, faqs }: { siteConfig: SiteConfig; faqs: FaqItem[] }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<string | null>(faqs[0]?.id ?? null);

  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    `Hello ${siteConfig.companyName} Support, I need assistance.`
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSending(false);
    }
  };

  const inputClass =
    'mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white placeholder:text-[#A3A3A3] focus:border-[#D4AF37]/60 focus:bg-[#121212] focus:outline-none';

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-14 sm:px-8 lg:px-12">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">Support Desk</p>
      <h1 className="mt-3 font-display text-[clamp(2.5rem,5vw,4.2rem)] font-normal leading-[1.04] text-white">
        Help, FAQ &amp; <span className="italic">direct contact</span>.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#A3A3A3]">
        Clear answers about turnaround, compliance, payments, and revisions—or send a direct message to our desk.
      </p>

      <div className="mt-10 grid gap-0 divide-y divide-[#2A2A2A] border-y border-[#2A2A2A] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="py-7 sm:pr-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#4ADE80]">
            Fastest response
          </p>
          <h2 className="mt-2 font-display text-2xl font-medium text-white">
            WhatsApp Support
          </h2>
          <p className="mt-1 font-mono text-xs text-[#A3A3A3]">+{siteConfig.whatsappNumber}</p>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 bg-[#16A34A] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-white transition hover:bg-[#15803D]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Open WhatsApp
          </a>
        </div>
        <div className="py-7 sm:pl-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3A3A3]">
            Studio &amp; Email
          </p>
          <h2 className="mt-2 font-display text-2xl font-medium text-white">Direct Desk</h2>
          <p className="mt-1 text-sm text-white">{siteConfig.contactEmail}</p>
          <p className="mt-1 text-xs text-[#A3A3A3]">{siteConfig.officeLocation}</p>
        </div>
      </div>

      {/* Inquiry Form */}
      <div className="mt-12 border border-[#2A2A2A] bg-[#121212] p-7 sm:p-10">
        <h2 className="font-display text-3xl font-normal text-white">Send an inquiry</h2>
        {sent ? (
          <div className="mt-5 flex items-center gap-2.5 border border-emerald-500/35 bg-[#0A1F14] p-4 text-sm text-emerald-300">
            <Check className="h-4 w-4 shrink-0" />
            <span>Your message has been delivered to our desk. We will respond shortly.</span>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="inq-name"
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]"
              >
                Full Name
              </label>
              <input
                id="inq-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="inq-email"
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]"
              >
                Email Address
              </label>
              <input
                id="inq-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="inq-phone"
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]"
              >
                Phone / WhatsApp (Optional)
              </label>
              <input
                id="inq-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="inq-subject"
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]"
              >
                Subject
              </label>
              <input
                id="inq-subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="inq-msg"
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#A3A3A3]"
              >
                Message
              </label>
              <textarea
                id="inq-msg"
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className={inputClass}
              />
            </div>
            {error && (
              <p className="text-xs text-rose-200 sm:col-span-2">{error}</p>
            )}
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={sending}
                className="border border-[#FACC15] bg-[#FACC15] px-7 py-3 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-45"
              >
                {sending ? 'Sending...' : 'Send message'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="mt-16 divide-y divide-[#2A2A2A] border-y border-[#2A2A2A]">
        {faqs.map((f) => {
          const isOpen = openFaq === f.id;
          return (
            <div key={f.id}>
              <button
                type="button"
                onClick={() => setOpenFaq(isOpen ? null : f.id)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 py-5 text-left"
              >
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A3A3A3]">
                    {f.category}
                  </p>
                  <h3 className="mt-1 font-display text-base font-medium text-white">
                    {f.question}
                  </h3>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#A3A3A3] transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {isOpen && (
                <p className="pb-5 pr-8 text-sm leading-relaxed text-[#A3A3A3]">{f.answer}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
