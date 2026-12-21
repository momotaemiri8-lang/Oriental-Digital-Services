import { Star } from 'lucide-react';
import { OdsImage } from './OdsImage';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Package,
  Palette,
  Plane,
  Plus,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { mediaUrl, resolveMediaUrl } from '../../assets/media';
import { buildWhatsAppUrl, formatNgn } from '../../services/apiClient';
import type {
  AppRoute,
  FaqItem,
  PortfolioItem,
  ServiceCategory,
  ServiceItem,
  SiteConfig,
  TestimonialItem,
} from '../../types';
import { HeroStagger, Reveal } from './EditorialMotion';

interface HomeViewProps {
  siteConfig: SiteConfig;
  services: ServiceItem[];
  portfolioItems?: PortfolioItem[];
  faqs: FaqItem[];
  testimonials: TestimonialItem[];
  onOpenChat: () => void;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ServiceCategory | 'all'; serviceSlug?: string }
  ) => void;
}

type MatcherKey = 'design' | 'photo_doc' | 'travel_shipping';

const MATCHER_TABS: Array<{
  key: MatcherKey;
  label: string;
  heading: string;
  summary: string;
  deliverables: string[];
  ctaLabel: string;
  targetRoute: AppRoute;
  targetCategory?: ServiceCategory | 'all';
  image: string;
  imageAlt: string;
}> = [
  {
    key: 'design',
    label: 'Design & Branding',
    heading: 'Signature visuals engineered to convert on print and screen',
    summary:
      'From urgent event flyers to full corporate identity packages, every file is composed cleanly and delivered ready for digital publishing or press.',
    deliverables: [
      'Event flyers, campaign posters & social promo kits',
      'Business logos, letterheads & print-ready business cards',
      'Company & staff work ID card design layouts',
      'AI-assisted creative brief structuring before production',
    ],
    ctaLabel: 'Browse Design Services',
    targetRoute: 'services',
    targetCategory: 'design',
    image: 'media:luxDesignBranding',
    imageAlt: 'Black and gold corporate branding stationery, business cards, and print collateral',
  },
  {
    key: 'photo_doc',
    label: 'Photo & Document Prep',
    heading: 'Precision studio retouching and structured document packs',
    summary:
      'Upload reference images for careful photo retouching and framing, or draft structured business letters, checklists, and export-ready PDFs.',
    deliverables: [
      'Natural portrait retouching, cleanup & background removal',
      'ID photo framing preserving true likeness and proportions',
      'Business letters, legal/property outlines & checklists',
      'Instant PDF export with clear review disclaimers',
    ],
    ctaLabel: 'Open Preparation Centres',
    targetRoute: 'document-centre',
    image: 'media:luxPhotoEditing',
    imageAlt: 'Dark studio photo retouching workstation with crisp editorial lighting',
  },
  {
    key: 'travel_shipping',
    label: 'Travel & Shipping',
    heading: 'Organized trade documentation and guided flight support',
    summary:
      'Prepare accurate commercial shipping dossiers and submit structured travel requests fulfilled exclusively with authorized booking partners.',
    deliverables: [
      'Commercial invoices & packing list preparation',
      'Customs clearance documentation checklists',
      'Multi-option flight itinerary requests with verified quotes',
      'Direct status tracking and WhatsApp coordination',
    ],
    ctaLabel: 'Open Travel Desk',
    targetRoute: 'travel',
    image: 'media:luxTravelFlights',
    imageAlt: 'Executive travel itinerary and flight desk showcase in black and gold',
  },
];

const CORE_SERVICES = [
  {
    title: 'Graphic Design & Branding',
    desc: 'Event flyers, company logos, business cards, letterheads, promotional graphics, and corporate ID badge designs.',
    turnaround: '24h – 5 days',
    image: 'media:luxDesignBranding',
    icon: Palette,
    route: 'services' as AppRoute,
    category: 'design' as ServiceCategory,
  },
  {
    title: 'Photo Editing & Retouching',
    desc: 'Clean retouching, background replacement, ID photo framing, tonal correction, and consensual creative composites.',
    turnaround: '12 – 24 hours',
    image: 'media:luxPhotoEditing',
    icon: ImageIcon,
    route: 'photo-centre' as AppRoute,
  },
  {
    title: 'Document Preparation',
    desc: 'Structured business correspondence, legal and property draft outlines, readiness checklists, and clean PDF export.',
    turnaround: 'Same day – 48h',
    image: 'media:luxDocumentPrep',
    icon: FileText,
    route: 'document-centre' as AppRoute,
  },
  {
    title: 'Shipping & Customs Assistance',
    desc: 'Organized commercial invoices, packing lists, and clearance documentation packs ready for authorized freight review.',
    turnaround: '24 – 48 hours',
    image: 'media:luxShippingCustoms',
    icon: Package,
    route: 'services' as AppRoute,
    category: 'document' as ServiceCategory,
  },
  {
    title: 'Travel & Flight Services',
    desc: 'Structured domestic and international itinerary requests quoted and booked solely through authorized travel partners.',
    turnaround: 'Guided quote',
    image: 'media:luxTravelFlights',
    icon: Plane,
    route: 'travel' as AppRoute,
  },
];

const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Submit your request & files',
    desc: 'Choose a service, share exact details, and upload reference assets or supporting documents securely.',
  },
  {
    step: '02',
    title: 'Confirm scope & payment',
    desc: 'Review your tracked order reference, clear base pricing, and invoice inside your client dashboard.',
  },
  {
    step: '03',
    title: 'Design, edit & review updates',
    desc: 'Receive drafts, exchange revision notes directly on the order thread, and monitor real-time progress.',
  },
  {
    step: '04',
    title: 'Final delivery & ongoing support',
    desc: 'Download print-ready files, export structured PDFs, and reach us anytime on WhatsApp for follow-ups.',
  },
];

export function HomeView({
  siteConfig,
  services,
  portfolioItems = [],
  faqs,
  testimonials,
  onOpenChat,
  onNavigate,
}: HomeViewProps) {
  const [reviewsShown, setReviewsShown] = useState(6);
  useEffect(() => {
    if (window.location.hash === '#client-feedback') {
      document.getElementById('client-feedback')?.scrollIntoView({ block: 'start' });
    }
  }, []);
  const [openFaq, setOpenFaq] = useState<string | null>(faqs[0]?.id ?? null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [activeMatcher, setActiveMatcher] = useState<MatcherKey>('design');
  const [lightbox, setLightbox] = useState<PortfolioItem | null>(null);

  const visibility = {
    aiHub: siteConfig.sectionVisibility?.aiHub !== false,
    portfolio: siteConfig.sectionVisibility?.portfolio !== false,
    services: siteConfig.sectionVisibility?.services !== false,
    testimonials: siteConfig.sectionVisibility?.testimonials !== false,
    partnerLogos: siteConfig.sectionVisibility?.partnerLogos !== false,
    process: siteConfig.sectionVisibility?.process !== false,
    faq: siteConfig.sectionVisibility?.faq !== false,
  };

  const aiModes = siteConfig.aiFeatureModes ?? {
    chat: 'auto',
    brief: 'auto',
    document: 'auto',
    photo: 'auto',
  };

  const modeLabel = (mode: 'auto' | 'manual_approval') =>
    mode === 'manual_approval' ? 'AI + Manual Review' : 'Instant AI';

  const featuredServices = services.filter((s) => s.featured).slice(0, 6);
  const visiblePortfolio = portfolioItems.filter((item) => item.visible).slice(0, 6);
  const currencyLabel = siteConfig.currencyDisplay || 'NGN';
  const heroImg = resolveMediaUrl(siteConfig.heroImageUrl, mediaUrl('luxHeroStudio'));
  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    `Hello ${siteConfig.companyName}, I want to start an order.`
  );

  const activeTabIndex = MATCHER_TABS.findIndex((t) => t.key === activeMatcher);
  const currentMatcher = MATCHER_TABS[activeTabIndex] ?? MATCHER_TABS[0];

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

  const scrollToMatcher = () => {
    const el = document.getElementById('service-matcher');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else onNavigate('pricing');
  };

  const aiHubCards = [
    {
      id: 'ai-chat',
      title: 'AI Studio Assistant',
      desc: 'Get instant service recommendations, pricing guidance, and order prep answers.',
      status: modeLabel(aiModes.chat),
      icon: Sparkles,
      cta: 'Launch Chat',
      action: onOpenChat,
    },
    {
      id: 'ai-doc',
      title: 'AI Document Generator',
      desc: 'Draft structured business letters, outlines, checklists, and export-ready PDFs.',
      status: modeLabel(aiModes.document),
      icon: FileText,
      cta: 'Draft Document',
      action: () => onNavigate('document-centre'),
    },
    {
      id: 'ai-photo',
      title: 'AI Photo Editor & Enhancer',
      desc: 'Prepare retouching briefs, background replacements, and compliant ID photo framing.',
      status: modeLabel(aiModes.photo),
      icon: ImageIcon,
      cta: 'Open Photo Studio',
      action: () => onNavigate('photo-centre'),
    },
    {
      id: 'ai-matcher',
      title: 'AI Brief & Quote Matcher',
      desc: 'Turn rough project ideas into structured briefs or match the right service rate fast.',
      status: modeLabel(aiModes.brief),
      icon: Wand2,
      cta: 'Match Service',
      action: scrollToMatcher,
    },
  ];

  return (
    <div className="bg-[#0A0A0A] text-white">
      {/* Optional Dismissible Announcement Strip */}
      {siteConfig.announcement && !bannerDismissed && (
        <div className="flex items-center justify-center gap-3 border-b border-[#D4AF37]/30 bg-[#121212] px-4 py-2 text-center text-xs font-medium text-[#F5D76E]">
          <span>{siteConfig.announcement}</span>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="rounded p-0.5 text-[#A3A3A3] transition hover:text-[#FACC15]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* B. SPLIT HERO SECTION */}
      <section className="relative overflow-hidden border-b border-[#D4AF37]/20 bg-[#0A0A0A]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 right-0 h-[420px] w-[420px] rounded-full bg-[#D4AF37]/8 blur-[120px]"
        />
        <div className="relative mx-auto max-w-7xl px-5 pt-14 pb-16 sm:px-8 lg:pt-20 lg:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-6">
              <HeroStagger delay={0}>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                  {siteConfig.heroEyebrow || siteConfig.companyName}
                </p>
              </HeroStagger>

              <HeroStagger delay={70}>
                <h1 className="mt-4 font-display text-[clamp(2.5rem,5.2vw,4.15rem)] font-extrabold leading-[1.04] tracking-[-0.035em] text-white">
                  {siteConfig.heroTitle || 'I Design. I Edit. I Deliver.'}
                </h1>
              </HeroStagger>

              <HeroStagger delay={140}>
                <p className="mt-5 max-w-xl text-base leading-[1.7] text-[#A3A3A3] sm:text-lg">
                  {siteConfig.heroSubtitle ||
                    'Your dependable digital service studio for graphic design, photo editing, structured document preparation, shipping & customs assistance, and guided travel bookings.'}
                </p>
              </HeroStagger>

              <HeroStagger delay={210}>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('services', { category: 'all' })}
                    className="group inline-flex items-center gap-2 rounded-full bg-[#FACC15] px-7 py-3.5 text-sm font-bold text-[#0A0A0A] shadow-[0_8px_28px_rgba(250,204,21,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FDE047]"
                  >
                    <span>Start an Order</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#121212] px-6 py-3.5 text-sm font-semibold text-[#F5D76E] transition hover:border-[#FACC15] hover:text-white"
                  >
                    <MessageCircle className="h-4 w-4 text-[#4ADE80]" />
                    <span>Chat on WhatsApp</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </a>
                </div>
              </HeroStagger>

              {/* Compact Trust Bar (Real Data Only) */}
              <HeroStagger delay={280}>
                <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#D4AF37]/20 pt-6 text-xs font-medium text-[#A3A3A3]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                    <span className="font-semibold text-white tabular-nums">{services.length}</span>{' '}
                    published services
                  </span>
                  <span aria-hidden="true" className="hidden text-[#D4AF37]/40 sm:inline">
                    ·
                  </span>
                  {testimonials.length > 0 ? (
              <>
                <div className="mt-10 grid gap-6 md:grid-cols-3">
                  {testimonials.slice(0, reviewsShown).map((t) => (
                    <article
                      key={t.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#2A2A2A] bg-[#121212] p-6 transition hover:border-[#D4AF37]/50"
                    >
                      <div>
                        {typeof t.rating === 'number' && (
                          <div className="flex gap-0.5" role="img" aria-label={`Rated ${t.rating} out of 5`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                aria-hidden="true"
                                className={`h-4 w-4 ${n <= (t.rating ?? 0) ? 'fill-[#FACC15] text-[#FACC15]' : 'text-[#3A3A3A]'}`}
                              />
                            ))}
                          </div>
                        )}
                        <p className="mt-4 text-sm leading-relaxed text-white">“{t.quote}”</p>
                      </div>
                      <div className="mt-6 border-t border-[#2A2A2A] pt-4">
                        <p className="text-sm font-bold text-[#F5D76E]">{t.clientName}</p>
                        {(t.role || t.company) && (
                          <p className="text-xs text-[#A3A3A3]">{[t.role, t.company].filter(Boolean).join(' · ')}</p>
                        )}
                        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#D4AF37]/80">Verified client</p>
                      </div>
                    </article>
                  ))}
                </div>
                {testimonials.length > reviewsShown && (
                  <div className="mt-10 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setReviewsShown((n) => n + 6)}
                      className="min-h-[44px] rounded-full border border-[#D4AF37]/40 bg-[#181818] px-6 py-2.5 text-sm font-semibold text-[#F5D76E] transition hover:border-[#FACC15] hover:text-white"
                    >
                      Show more reviews ({testimonials.length - reviewsShown} remaining)
                    </button>
                  </div>
                )}
              </>
            ) : (
                    <span>Direct WhatsApp desk</span>
                  )}
                  <span aria-hidden="true" className="hidden text-[#D4AF37]/40 sm:inline">
                    ·
                  </span>
                  <span>Transparent {currencyLabel} base pricing</span>
                </div>
              </HeroStagger>
            </div>

            {/* Right Showcase Card */}
            <HeroStagger delay={160} className="lg:col-span-6">
              <div className="group overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#121212] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
                <div className="aspect-[16/11] overflow-hidden bg-[#181818]">
                  <OdsImage src={heroImg} alt={`${siteConfig.companyName} creative studio showcase`} width={1376} height={768} priority
                    className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#D4AF37]/25 bg-[#121212] px-6 py-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
                      Direct Studio Support
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-white">
                      Design · Photo · Documents · Shipping · Travel
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('pricing')}
                    className="group/btn inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#181818] px-4 py-2 text-xs font-semibold text-[#F5D76E] transition hover:border-[#FACC15] hover:bg-[#FACC15] hover:text-[#0A0A0A]"
                  >
                    <span>View Rates</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
                  </button>
                </div>
              </div>
            </HeroStagger>
          </div>
        </div>
      </section>

      {/* C. AI QUICK-ACCESS HUB (Directly Below Hero) */}
      {visibility.aiHub && (
        <section
          aria-label="AI Quick-Access Hub"
          className="border-b border-[#D4AF37]/20 bg-[#0D0D0D]"
        >
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                    AI Studio Hub
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.025em] text-white sm:text-3xl">
                    Launch intelligent workflows in one click
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('ai-design')}
                  className="group inline-flex w-fit shrink-0 items-center gap-1.5 text-sm font-semibold text-[#F5D76E] transition hover:text-[#FACC15]"
                >
                  <span>Open AI Brief Studio</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
            </Reveal>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {aiHubCards.map((card, idx) => {
                const Icon = card.icon;
                return (
                  <Reveal key={card.id} delay={idx * 65}>
                    <div className="group flex h-full flex-col justify-between rounded-2xl border border-[#2A2A2A] bg-[#121212] p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/70 hover:shadow-[0_14px_38px_rgba(212,175,55,0.12)]">
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#181818] text-[#FACC15] transition-colors group-hover:border-[#FACC15]">
                            <Icon className="h-5 w-5" />
                          </div>
                          <span className="text-[11px] font-semibold text-[#D4AF37]">
                            {card.status}
                          </span>
                        </div>
                        <h3 className="mt-5 font-display text-lg font-bold text-white">
                          {card.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#A3A3A3]">{card.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={card.action}
                        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] px-4 py-2.5 text-xs font-bold text-[#0A0A0A] transition hover:bg-[#FDE047]"
                      >
                        <span>{card.cta}</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Partner Logos Strip (Only when admin configures real logos) OR Studio Capabilities Bar */}
      {visibility.partnerLogos && siteConfig.partnerLogos && siteConfig.partnerLogos.length > 0 ? (
        <section className="border-b border-[#2A2A2A] bg-[#0A0A0A]">
          <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
            <p className="text-center text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Trusted Partners &amp; Collaborators
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
              {siteConfig.partnerLogos.map((partner) => (
                <div key={partner.id} className="text-center">
                  <p className="font-display text-sm font-bold text-white">{partner.name}</p>
                  {partner.subtitle && (
                    <p className="text-[11px] text-[#A3A3A3]">{partner.subtitle}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="border-b border-[#2A2A2A] bg-[#0A0A0A]">
          <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#A3A3A3]">
              <span>Graphic Design</span>
              <span>Brand Identity</span>
              <span>Photo Editing</span>
              <span>Document Prep</span>
              <span>Shipping &amp; Customs</span>
              <span>Travel Support</span>
            </div>
          </div>
        </section>
      )}

      {/* D. DYNAMIC CASE STUDIES ("OUR WORK") */}
      {visibility.portfolio && visiblePortfolio.length > 0 && (
        <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Our Work
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                  Built for clarity, speed, and real-world use
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('portfolio')}
                className="group inline-flex w-fit shrink-0 items-center gap-1.5 text-sm font-semibold text-[#F5D76E] transition hover:text-[#FACC15]"
              >
                <span>View all work</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {visiblePortfolio.map((cs, idx) => {
              const imgSrc = resolveMediaUrl(cs.imageUrl, mediaUrl('luxDesignBranding'));
              return (
                <Reveal key={cs.id} delay={(idx % 3) * 70}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#2A2A2A] bg-[#121212] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/60 hover:shadow-[0_18px_45px_rgba(0,0,0,0.55)]">
                    <button
                      type="button"
                      onClick={() => setLightbox(cs)}
                      className="block aspect-[4/3] w-full overflow-hidden bg-[#181818] text-left"
                      aria-label={`Preview ${cs.title}`}
                    >
                      <img
                        src={imgSrc}
                        alt={cs.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                    </button>
                    <div className="flex flex-1 flex-col p-6">
                      <p className="text-xs font-semibold text-[#D4AF37]">
                        {cs.category} · {cs.turnaround}
                      </p>
                      <h3 className="mt-2 font-display text-lg font-bold text-white">{cs.title}</h3>
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-[#A3A3A3]">
                        {cs.summary}
                      </p>
                      <button
                        type="button"
                        onClick={() => setLightbox(cs)}
                        className="group/link mt-5 inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[#FACC15] transition hover:text-[#FDE047]"
                      >
                        <span>View project</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/link:translate-x-1" />
                      </button>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </section>
      )}

      {/* E. INTERACTIVE SERVICE MATCHER TABS */}
      <section
        id="service-matcher"
        className="border-y border-[#D4AF37]/20 bg-[#0D0D0D]"
      >
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                Service Matcher
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                What do you need help with today?
              </h2>
            </div>
          </Reveal>

          {/* Sliding Segmented Control */}
          <div className="mx-auto mt-8 max-w-2xl">
            <div
              role="tablist"
              aria-label="Service categories"
              className="relative grid grid-cols-1 gap-1 rounded-2xl border border-[#2A2A2A] bg-[#121212] p-1.5 sm:grid-cols-3 sm:rounded-full"
            >
              <span
                aria-hidden="true"
                style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
                className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 hidden w-[calc((100%-0.75rem)/3)] rounded-full bg-[#FACC15] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:block"
              />
              {MATCHER_TABS.map((t) => {
                const selected = t.key === activeMatcher;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveMatcher(t.key)}
                    className={`relative z-10 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors duration-200 sm:rounded-full ${
                      selected
                        ? 'bg-[#FACC15] text-[#0A0A0A] sm:bg-transparent'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Animated Cross-Fade Panel */}
          <div
            key={currentMatcher.key}
            role="tabpanel"
            className="mt-10 grid items-center gap-8 rounded-2xl border border-[#D4AF37]/25 bg-[#121212] p-6 sm:p-10 lg:grid-cols-12 animate-tab-panel"
          >
            <div className="lg:col-span-6">
              <h3 className="font-display text-2xl font-bold tracking-[-0.02em] text-white">
                {currentMatcher.heading}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#A3A3A3] sm:text-base">
                {currentMatcher.summary}
              </p>
              <ul className="mt-6 space-y-3">
                {currentMatcher.deliverables.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-white">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      currentMatcher.targetRoute,
                      currentMatcher.targetCategory
                        ? { category: currentMatcher.targetCategory }
                        : undefined
                    )
                  }
                  className="group inline-flex items-center gap-2 rounded-full bg-[#FACC15] px-6 py-3 text-sm font-bold text-[#0A0A0A] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FDE047]"
                >
                  <span>{currentMatcher.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-[#F5D76E] transition hover:text-[#FACC15]"
                >
                  Ask on WhatsApp
                </a>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="aspect-[4/3] overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#181818]">
                <img
                  src={resolveMediaUrl(currentMatcher.image, '')}
                  alt={currentMatcher.imageAlt}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* F. CORE SERVICES GRID */}
      {visibility.services && (
        <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Core Services
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                  Five focused departments under one roof
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('services', { category: 'all' })}
                className="group inline-flex w-fit shrink-0 items-center gap-1.5 text-sm font-semibold text-[#F5D76E] transition hover:text-[#FACC15]"
              >
                <span>Browse full catalogue</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {CORE_SERVICES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.title} delay={(idx % 3) * 70}>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(item.route, item.category ? { category: item.category } : undefined)
                    }
                    className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#2A2A2A] bg-[#121212] text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/70 hover:shadow-[0_14px_40px_rgba(212,175,55,0.1)]"
                  >
                    <div className="aspect-[16/9] w-full overflow-hidden bg-[#181818]">
                      <img
                        src={resolveMediaUrl(item.image, '')}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#181818] text-[#FACC15]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <h3 className="font-display text-lg font-bold text-white">
                            {item.title}
                          </h3>
                        </div>
                        <p className="mt-3 text-sm leading-relaxed text-[#A3A3A3]">{item.desc}</p>
                      </div>
                      <div className="mt-6 flex items-center justify-between border-t border-[#2A2A2A] pt-4 text-xs font-medium text-[#A3A3A3]">
                        <span>{item.turnaround}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#FACC15]">
                          Explore
                          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                        </span>
                      </div>
                    </div>
                  </button>
                </Reveal>
              );
            })}

            {/* Gold-Accented AI Brief Studio Card */}
            <Reveal delay={140}>
              <button
                type="button"
                onClick={() => onNavigate('ai-design')}
                className="group flex h-full w-full flex-col justify-between rounded-2xl border border-[#D4AF37]/45 bg-[#181408] p-7 text-left text-white transition-all duration-300 hover:-translate-y-0.5 hover:border-[#FACC15]"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#FACC15]">
                    Included Studio Tool
                  </p>
                  <h3 className="mt-3 font-display text-2xl font-bold text-white">
                    AI Design Brief Studio
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#D4D4D4]">
                    Not sure how to structure your project? Draft a clear, designer-ready creative brief in minutes before placing your order.
                  </p>
                </div>
                <span className="mt-8 inline-flex w-fit items-center gap-2 rounded-full bg-[#FACC15] px-5 py-2.5 text-xs font-bold text-[#0A0A0A] transition group-hover:bg-[#FDE047]">
                  Open Brief Studio
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </span>
              </button>
            </Reveal>
          </div>

          {/* Real Published Base Rates Preview */}
          {featuredServices.length > 0 && (
            <Reveal delay={120}>
              <div className="mt-14 overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#121212]">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2A2A2A] bg-[#181818] px-6 py-4">
                  <p className="text-sm font-bold text-[#F5D76E]">
                    Published Base Rates ({currencyLabel})
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('pricing')}
                    className="group inline-flex items-center gap-1 text-xs font-semibold text-[#FACC15] hover:text-[#FDE047]"
                  >
                    Full rate card &amp; estimator
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
                <div className="divide-y divide-[#2A2A2A]">
                  {featuredServices.map((srv) => {
                    const discount = srv.discountPercent && srv.discountPercent > 0 ? srv.discountPercent : 0;
                    const discountedPrice = discount
                      ? Math.round(srv.priceNgn * (1 - discount / 100))
                      : srv.priceNgn;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => onNavigate('service-detail', { serviceSlug: srv.slug })}
                        className="group grid w-full grid-cols-1 items-center gap-2 px-6 py-4 text-left transition hover:bg-[#181818] sm:grid-cols-12"
                      >
                        <div className="sm:col-span-5">
                          <p className="text-sm font-semibold text-white">{srv.title}</p>
                          {(discount > 0 || (srv.expressFeeNgn ?? 0) > 0) && (
                            <p className="mt-0.5 text-[11px] text-[#D4AF37]">
                              {discount > 0 ? `${discount}% promo applied` : ''}
                              {discount > 0 && (srv.expressFeeNgn ?? 0) > 0 ? ' · ' : ''}
                              {(srv.expressFeeNgn ?? 0) > 0
                                ? `Express +${formatNgn(srv.expressFeeNgn!)}`
                                : ''}
                            </p>
                          )}
                        </div>
                        <p className="text-xs text-[#A3A3A3] capitalize sm:col-span-3">
                          {srv.category} · {srv.turnaround}
                        </p>
                        <div className="sm:col-span-2 sm:text-right">
                          <p className="font-mono text-sm font-bold tabular-nums text-[#F5D76E]">
                            {formatNgn(discountedPrice)}
                          </p>
                          {discount > 0 && (
                            <p className="font-mono text-[11px] text-[#737373] line-through tabular-nums">
                              {formatNgn(srv.priceNgn)}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FACC15] sm:col-span-2 sm:justify-end">
                          Order
                          <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Reveal>
          )}
        </section>
      )}

      {/* G. SOCIAL PROOF & TESTIMONIALS (Real Records Only) */}
      {visibility.testimonials && (
        <section id="client-feedback" className="scroll-mt-24 border-y border-[#D4AF37]/20 bg-[#0D0D0D]">
          <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
            <Reveal>
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                  Client Feedback
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                  Professional client feedback
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#A3A3A3]">
                  Reviews from verified clients on completed orders, covering quality and reliability.
                </p>
              </div>
            </Reveal>

            {testimonials.length > 0 ? (
              <div className="mt-10 grid gap-6 md:grid-cols-3">
                {testimonials.slice(0, 6).map((t) => (
                  <article
                    key={t.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#2A2A2A] bg-[#121212] p-6 transition hover:border-[#D4AF37]/50"
                  >
                    <p className="text-sm leading-relaxed text-white">“{t.quote}”</p>
                    <div className="mt-6 border-t border-[#2A2A2A] pt-4">
                      <p className="text-sm font-bold text-[#F5D76E]">{t.clientName}</p>
                      {(t.role || t.company) && (
                        <p className="text-xs text-[#A3A3A3]">
                          {[t.role, t.company].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-[#2A2A2A] bg-[#121212] p-8 sm:flex sm:items-center sm:justify-between sm:gap-8">
                <div className="max-w-2xl">
                  <p className="text-base font-semibold text-white">
                    Verified reviews are published strictly from approved client submissions.
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
                    We never display placeholder ratings, invented star counts, or fabricated endorsements. Completed orders are tracked directly inside your client portal with clear revision history and receipts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('auth')}
                  className="mt-5 shrink-0 rounded-full border border-[#D4AF37]/40 bg-[#181818] px-5 py-2.5 text-sm font-semibold text-[#F5D76E] transition hover:border-[#FACC15] hover:text-white sm:mt-0"
                >
                  Open Client Portal
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* H. NUMBERED 4-STEP PROCESS */}
      {visibility.process && (
        <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">
                How We Work
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                Four clear steps from request to delivery
              </h2>
            </div>
          </Reveal>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PROCESS_STEPS.map((item, idx) => (
              <Reveal key={item.step} delay={idx * 75}>
                <div className="flex h-full flex-col rounded-2xl border border-[#2A2A2A] bg-[#121212] p-6 transition hover:border-[#D4AF37]/50">
                  <span className="font-mono text-2xl font-bold tabular-nums text-[#FACC15]">
                    {item.step}
                  </span>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">{item.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* I. EXPANDABLE ACCORDION FAQ */}
      {visibility.faq && faqs.length > 0 && (
        <section id="faq-section" className="border-t border-[#D4AF37]/20 bg-[#0D0D0D]">
          <div className="mx-auto max-w-4xl px-5 py-20 sm:px-8 lg:py-24">
            <Reveal>
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D4AF37]">FAQ</p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl">
                  Common questions before you order
                </h2>
              </div>
            </Reveal>

            <div className="mt-10 divide-y divide-[#2A2A2A] rounded-2xl border border-[#2A2A2A] bg-[#121212]">
              {faqs.map((faq) => {
                const isOpen = openFaq === faq.id;
                return (
                  <div key={faq.id} className="px-6">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : faq.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left"
                    >
                      <span className="font-display text-base font-semibold text-white">
                        {faq.question}
                      </span>
                      <Plus
                        className={`h-5 w-5 shrink-0 text-[#A3A3A3] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isOpen ? 'rotate-45 text-[#FACC15]' : ''
                        }`}
                      />
                    </button>
                    <div className="bd-accordion-content" data-open={isOpen}>
                      <div className="bd-accordion-inner">
                        <p className="pb-5 pr-8 text-sm leading-relaxed text-[#A3A3A3]">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* J. CLOSING LUXURY CONVERSION CTA */}
      <section className="bg-[#0A0A0A] px-5 py-20 sm:px-8">
        <Reveal>
          <div className="mx-auto max-w-7xl overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-[#121212] px-6 py-16 text-center text-white shadow-[0_24px_70px_rgba(0,0,0,0.75)] sm:px-12 lg:py-20">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Ready to start?
            </p>
            <h2 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
              Let&apos;s get your next project delivered.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#A3A3A3] sm:text-base">
              Place your order online for tracked delivery and revisions, or message our team directly on WhatsApp for quick guidance.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('services', { category: 'all' })}
                className="group inline-flex items-center gap-2 rounded-full bg-[#FACC15] px-7 py-3.5 text-sm font-bold text-[#0A0A0A] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FDE047]"
              >
                <span>Start an Order</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#16A34A] px-7 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#15803D]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp +{siteConfig.whatsappNumber}</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('support')}
                className="rounded-full border border-[#D4AF37]/40 px-6 py-3.5 text-sm font-semibold text-[#F5D76E] transition hover:border-[#FACC15] hover:text-white"
              >
                Contact / Email Us
              </button>
            </div>
          </div>
        </Reveal>
      </section>

      {/* CASE STUDY LIGHTBOX */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-8 animate-enter"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#121212] text-white shadow-2xl md:grid-cols-12"
          >
            <div className="bg-[#181818] md:col-span-7">
              <img
                src={resolveMediaUrl(lightbox.imageUrl, mediaUrl('luxDesignBranding'))}
                alt={lightbox.title}
                className="h-full max-h-[70vh] w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between p-7 sm:p-8 md:col-span-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#D4AF37]">
                    {lightbox.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLightbox(null)}
                    aria-label="Close preview"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2A2A2A] text-[#A3A3A3] transition hover:border-[#D4AF37] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <h3 className="mt-4 font-display text-2xl font-bold text-white">
                  {lightbox.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#A3A3A3]">{lightbox.summary}</p>
                <p className="mt-5 border-t border-[#2A2A2A] pt-4 text-xs text-[#A3A3A3]">
                  Typical turnaround:{' '}
                  <span className="font-semibold text-[#F5D76E]">{lightbox.turnaround}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const target = lightbox;
                  setLightbox(null);
                  if (target.targetRoute === 'services') {
                    onNavigate('services', { category: target.targetCategory ?? 'all' });
                  } else {
                    onNavigate(target.targetRoute);
                  }
                }}
                className="group mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] px-5 py-3 text-sm font-bold text-[#0A0A0A] transition hover:bg-[#FDE047]"
              >
                <span>Start this service</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
