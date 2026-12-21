import { ArrowUpRight, MessageCircle } from 'lucide-react';
import { buildWhatsAppUrl } from '../../services/apiClient';
import type { AppRoute, ServiceCategory, SiteConfig } from '../../types';
import { buildPath } from '../../utils/router';
import { BrandMark } from './BrandMark';

interface FooterProps {
  siteConfig: SiteConfig;
  onNavigate: (
    route: AppRoute,
    options?: {
      category?: ServiceCategory | 'all';
      legalDoc?: 'privacy' | 'terms' | 'refunds' | 'compliance';
    }
  ) => void;
}

export function Footer({ siteConfig, onNavigate }: FooterProps) {
  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    `Hello ${siteConfig.companyName}, I would like to inquire about your services.`
  );

  const linkHandler =
    (
      route: AppRoute,
      options?: {
        category?: ServiceCategory | 'all';
        legalDoc?: 'privacy' | 'terms' | 'refunds' | 'compliance';
      }
    ) =>
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        onNavigate(route, options);
      }
    };

  const socialEntries = [
    { label: 'Instagram', url: siteConfig.socialLinks?.instagram },
    { label: 'Facebook', url: siteConfig.socialLinks?.facebook },
    { label: 'X', url: siteConfig.socialLinks?.x },
    { label: 'LinkedIn', url: siteConfig.socialLinks?.linkedin },
  ].filter((s): s is { label: string; url: string } => Boolean(s.url));

  return (
    <footer className="border-t border-[#D4AF37]/25 bg-[#0A0A0A] text-white">
      <div className="mx-auto max-w-7xl px-5 pt-16 pb-10 sm:px-8">
        <div className="grid gap-12 pb-14 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <BrandMark
                companyName={siteConfig.companyName}
                logoUrl={siteConfig.logoUrl}
              />
              <span className="font-display text-base font-bold tracking-[-0.02em] text-white">
                {siteConfig.companyName}
              </span>
            </div>
            <p className="mt-4 text-sm font-bold text-[#F5D76E]">{siteConfig.slogan}</p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#A3A3A3]">
              Graphic design, corporate branding, photo editing, structured document preparation, shipping &amp; customs assistance, and travel support.
            </p>
            {socialEntries.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-4 text-xs font-medium text-[#D4AF37]">
                {socialEntries.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 transition hover:text-[#FACC15]"
                  >
                    {s.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-10 sm:grid-cols-3 lg:col-span-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                Services
              </p>
              <ul className="mt-4 space-y-3 text-sm text-[#A3A3A3]">
                <li>
                  <a
                    href={buildPath('services', { category: 'design' })}
                    onClick={linkHandler('services', { category: 'design' })}
                    className="transition hover:text-white"
                  >
                    Graphic Design &amp; Branding
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('photo-centre')}
                    onClick={linkHandler('photo-centre')}
                    className="transition hover:text-white"
                  >
                    Photo Editing Centre
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('document-centre')}
                    onClick={linkHandler('document-centre')}
                    className="transition hover:text-white"
                  >
                    Document Preparation
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('services', { category: 'document' })}
                    onClick={linkHandler('services', { category: 'document' })}
                    className="transition hover:text-white"
                  >
                    Shipping &amp; Customs Prep
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('travel')}
                    onClick={linkHandler('travel')}
                    className="transition hover:text-white"
                  >
                    Travel &amp; Flight Services
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                Explore
              </p>
              <ul className="mt-4 space-y-3 text-sm text-[#A3A3A3]">
                <li>
                  <a
                    href={buildPath('portfolio')}
                    onClick={linkHandler('portfolio')}
                    className="transition hover:text-white"
                  >
                    Our Work
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('ai-design')}
                    onClick={linkHandler('ai-design')}
                    className="transition hover:text-white"
                  >
                    AI Design Studio
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('pricing')}
                    onClick={linkHandler('pricing')}
                    className="transition hover:text-white"
                  >
                    Pricing &amp; Estimator
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('about')}
                    onClick={linkHandler('about')}
                    className="transition hover:text-white"
                  >
                    About Studio
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('tools')}
                    onClick={linkHandler('tools')}
                    className="transition hover:text-white"
                  >
                    Oriental Digital Services Tools
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D4AF37]">
                Let&apos;s Talk
              </p>
              <ul className="mt-4 space-y-3 text-sm text-[#A3A3A3]">
                <li>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 font-semibold text-emerald-400 transition hover:text-emerald-300"
                  >
                    <MessageCircle className="h-4 w-4" />
                    +{siteConfig.whatsappNumber}
                  </a>
                </li>
                {siteConfig.contactEmail && (
                  <li>
                    <a
                      href={`mailto:${siteConfig.contactEmail}`}
                      className="transition hover:text-[#F5D76E]"
                    >
                      {siteConfig.contactEmail}
                    </a>
                  </li>
                )}
                <li>
                  <a
                    href={buildPath('support')}
                    onClick={linkHandler('support')}
                    className="transition hover:text-white"
                  >
                    Contact &amp; FAQ
                  </a>
                </li>
                <li>
                  <a
                    href={buildPath('auth')}
                    onClick={linkHandler('auth')}
                    className="transition hover:text-white"
                  >
                    Client Portal
                  </a>
                </li>
                <li>
                  <a
                    href={siteConfig.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 transition hover:text-[#F5D76E]"
                  >
                    orientalservices.com.ng
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-[#2A2A2A] pt-8 text-xs text-[#A3A3A3] sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span>© {new Date().getFullYear()} {siteConfig.companyName}</span>
            <a
              href="/legal/privacy"
              onClick={linkHandler('legal', { legalDoc: 'privacy' })}
              className="transition hover:text-[#F5D76E]"
            >
              Privacy
            </a>
            <a
              href="/legal/terms"
              onClick={linkHandler('legal', { legalDoc: 'terms' })}
              className="transition hover:text-[#F5D76E]"
            >
              Terms
            </a>
            <a
              href="/legal/refunds"
              onClick={linkHandler('legal', { legalDoc: 'refunds' })}
              className="transition hover:text-[#F5D76E]"
            >
              Refunds
            </a>
            <a
              href="/legal/compliance"
              onClick={linkHandler('legal', { legalDoc: 'compliance' })}
              className="transition hover:text-[#F5D76E]"
            >
              Compliance
            </a>
          </div>
          <p className="max-w-md leading-relaxed sm:text-right">
            Official government IDs, bank records, customs approvals, and airline tickets are issued solely by authorized institutions.
          </p>
        </div>
      </div>
    </footer>
  );
}
