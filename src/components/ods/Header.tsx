import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppRoute, PublicUser, ServiceCategory } from '../../types';
import { BrandMark } from './BrandMark';

interface HeaderProps {
  route: AppRoute;
  user: PublicUser | null;
  companyName: string;
  logoUrl?: string;
  onNavigate: (
    route: AppRoute,
    options?: { category?: ServiceCategory | 'all'; serviceSlug?: string }
  ) => void;
}

export function Header({ route, user, companyName, logoUrl, onNavigate }: HeaderProps) {
  const [servicesOpen, setServicesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Arrow keys move through menu items; Escape closes and returns focus to the trigger.
  const handleMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    if (e.key === 'Escape') {
      setServicesOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(i + step + items.length) % items.length]?.focus();
    }
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setServicesOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setServicesOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const go = (
    target: AppRoute,
    options?: { category?: ServiceCategory | 'all'; serviceSlug?: string }
  ) => {
    setServicesOpen(false);
    setMobileOpen(false);
    onNavigate(target, options);
  };

  const navLinkClass = (active: boolean) =>
    `bd-link-underline inline-flex items-center gap-1 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      active ? 'text-[#F5D76E]' : 'text-[#A3A3A3] hover:text-white'
    }`;

  const primaryLabel = user
    ? user.role === 'admin'
      ? 'Super Admin'
      : user.role === 'staff'
        ? 'Staff Desk'
        : 'Dashboard'
    : 'Start an Order';

  const primaryTarget: AppRoute = user
    ? user.role === 'admin'
      ? 'admin'
      : user.role === 'staff'
        ? 'staff'
        : 'dashboard'
    : 'services';

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-40 border-b border-[#D4AF37]/20 bg-[#0A0A0A]/95 backdrop-blur-md"
    >
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left"
        >
          <BrandMark companyName={companyName} logoUrl={logoUrl} />
          <span className="font-display text-[15px] font-bold tracking-[-0.02em] text-white">
            {companyName}
          </span>
        </button>

        {/* Zone 2: Clean 5-link navigation */}
        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
          <div className="relative">
            <button
              type="button"
              onClick={() => setServicesOpen((o) => !o)}
              ref={triggerRef}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setServicesOpen(false);
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setServicesOpen(true);
                  requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus());
                }
              }}
              aria-haspopup="true"
              aria-expanded={servicesOpen}
              data-active={
                servicesOpen ||
                route === 'services' ||
                route === 'service-detail' ||
                route === 'ai-design' ||
                route === 'photo-centre' ||
                route === 'document-centre' ||
                route === 'travel'
              }
              className={navLinkClass(
                servicesOpen ||
                  route === 'services' ||
                  route === 'service-detail' ||
                  route === 'ai-design' ||
                  route === 'photo-centre' ||
                  route === 'document-centre' ||
                  route === 'travel'
              )}
            >
              Services
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  servicesOpen ? 'rotate-180 text-[#D4AF37]' : ''
                }`}
              />
            </button>

            {servicesOpen && (
              <div ref={menuRef} onKeyDown={handleMenuKey} className="absolute left-0 top-full mt-4 w-[580px] rounded-2xl border border-[#D4AF37]/30 bg-[#121212] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.7)] animate-enter">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    {
                      title: 'Graphic Design & Branding',
                      desc: 'Event flyers, logos, business cards, letterheads & ID badges.',
                      action: () => go('services', { category: 'design' }),
                    },
                    {
                      title: 'Photo Editing Centre',
                      desc: 'Retouching, background removal, ID framing & restoration.',
                      action: () => go('photo-centre'),
                    },
                    {
                      title: 'Document Preparation',
                      desc: 'Business letters, drafts, checklists & instant PDF export.',
                      action: () => go('document-centre'),
                    },
                    {
                      title: 'Shipping & Customs Prep',
                      desc: 'Commercial invoices, packing lists & clearance packs.',
                      action: () => go('services', { category: 'document' }),
                    },
                    {
                      title: 'Travel & Flight Desk',
                      desc: 'Guided itinerary requests via authorized booking partners.',
                      action: () => go('travel'),
                    },
                    {
                      title: 'AI Design Brief Studio',
                      desc: 'Structure flyer, logo & campaign briefs in minutes.',
                      action: () => go('ai-design'),
                    },
                  ].map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={item.action}
                      className="group rounded-xl border border-transparent p-3 text-left transition-all duration-200 hover:border-[#D4AF37]/35 hover:bg-[#181818]"
                    >
                      <p className="flex items-center justify-between text-sm font-semibold text-white group-hover:text-[#F5D76E]">
                        <span>{item.title}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#FACC15] opacity-0 transition-all duration-200 group-hover:translate-x-1 group-hover:opacity-100" />
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#A3A3A3]">{item.desc}</p>
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#2A2A2A] pt-4 text-xs font-medium">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => go('pricing')}
                      className="text-[#A3A3A3] transition hover:text-[#F5D76E]"
                    >
                      Pricing &amp; Estimator
                    </button>
                    <button
                      type="button"
                      onClick={() => go('tools')}
                      className="text-[#A3A3A3] transition hover:text-[#F5D76E]"
                    >
                      Oriental Digital Services Tools
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => go('services', { category: 'all' })}
                    className="inline-flex items-center gap-1 font-semibold text-[#FACC15] hover:text-[#FDE047]"
                  >
                    All Services
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => go('portfolio')}
            data-active={route === 'portfolio'}
            className={navLinkClass(route === 'portfolio')}
          >
            Our Work
          </button>

          <button
            type="button"
            onClick={() => go('about')}
            data-active={route === 'about'}
            className={navLinkClass(route === 'about')}
          >
            About
          </button>

          <button
            type="button"
            onClick={() => {
              if (route === 'home') {
                setServicesOpen(false);
                setMobileOpen(false);
                document.getElementById('faq-section')?.scrollIntoView({ behavior: 'smooth' });
              } else {
                go('support');
              }
            }}
            className={navLinkClass(false)}
          >
            FAQ
          </button>

          <button
            type="button"
            onClick={() => go('support')}
            data-active={route === 'support'}
            className={navLinkClass(route === 'support')}
          >
            Contact
          </button>
        </nav>

        {/* Zone 3: High-Visibility Amber Yellow Primary CTA + Mobile Toggle */}
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => go(primaryTarget, primaryTarget === 'services' ? { category: 'all' } : undefined)}
            className="group hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#FACC15] px-5 py-2.5 text-sm font-bold text-[#0A0A0A] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#FDE047] sm:inline-flex"
          >
            <span>{primaryLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/30 text-[#F5D76E] transition hover:border-[#FACC15] hover:bg-[#181818] lg:hidden"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Obsidian & Gold Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-x-0 top-[72px] bottom-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#0A0A0A] px-6 py-6 text-white lg:hidden animate-enter">
          <nav className="divide-y divide-[#2A2A2A]" aria-label="Mobile navigation">
            {[
              { label: 'Home', route: 'home' as AppRoute },
              { label: 'All Services', route: 'services' as AppRoute },
              { label: 'Our Work', route: 'portfolio' as AppRoute },
              { label: 'Client Feedback', route: 'home' as AppRoute, anchor: 'client-feedback' },
              { label: 'AI Design Brief Studio', route: 'ai-design' as AppRoute },
              { label: 'Photo Editing Centre', route: 'photo-centre' as AppRoute },
              { label: 'Document Preparation Centre', route: 'document-centre' as AppRoute },
              { label: 'Travel & Flight Desk', route: 'travel' as AppRoute },
              { label: 'Pricing & Estimator', route: 'pricing' as AppRoute },
              { label: 'About', route: 'about' as AppRoute },
              { label: 'FAQ & Support', route: 'support' as AppRoute },
              { label: 'Oriental Digital Services Tools', route: 'tools' as AppRoute },
              { label: 'User & Owner Manual', route: 'manual' as AppRoute },
              { label: 'Legal & Compliance', route: 'legal' as AppRoute },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  go(item.route, item.route === 'services' ? { category: 'all' } : undefined);
                  if (item.anchor) {
                    const target = item.anchor;
                    window.setTimeout(
                      () => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                      200
                    );
                  }
                }}
                className="flex w-full items-center justify-between py-3.5 text-left text-base font-medium text-white transition hover:text-[#F5D76E]"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-4 w-4 text-[#D4AF37]" />
              </button>
            ))}
          </nav>

          <div className="mt-6 space-y-3 border-t border-[#2A2A2A] pt-6">
            <button
              type="button"
              onClick={() =>
                go(primaryTarget, primaryTarget === 'services' ? { category: 'all' } : undefined)
              }
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] py-3.5 text-sm font-bold text-[#0A0A0A] transition hover:bg-[#FDE047]"
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4" />
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => go('auth')}
                className="flex w-full items-center justify-center rounded-full border border-[#D4AF37]/40 py-3 text-sm font-semibold text-[#F5D76E] transition hover:bg-[#181818]"
              >
                Client Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
