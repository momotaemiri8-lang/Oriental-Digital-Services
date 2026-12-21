import { ShieldCheck } from 'lucide-react';
import type { AppRoute, SiteConfig } from '../../types';
import { Breadcrumbs } from './Breadcrumbs';

interface LegalViewProps {
  docKey: 'privacy' | 'terms' | 'refunds' | 'compliance';
  siteConfig: SiteConfig;
  onNavigate: (
    route: AppRoute,
    options?: { legalDoc?: 'privacy' | 'terms' | 'refunds' | 'compliance' }
  ) => void;
}

const DOCS: Record<
  'privacy' | 'terms' | 'refunds' | 'compliance',
  { title: string; updated: string; sections: Array<{ heading: string; body: string }> }
> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Information We Collect',
        body: 'We collect account details (name, email, phone), project briefs, uploaded reference files, messages, and billing references solely to fulfill your service requests.',
      },
      {
        heading: 'How Your Files & Data Are Protected',
        body: 'Passwords are hashed with scrypt, sessions are stored hashed server-side, uploaded files sit in private storage accessible only to you and authorized staff, and AI assistant queries run server-side with store disabled.',
      },
      {
        heading: 'Your Data Rights',
        body: 'You may export a copy of your account data or request account deletion anytime inside Customer Dashboard → Settings → Privacy & Data Controls.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Service Scope',
        body: 'Oriental Digital Services provides graphic design, branding, photo editing, structured document preparation, and assisted travel request services.',
      },
      {
        heading: 'Client Responsibilities',
        body: 'You confirm you hold rights and explicit consent for all logos, photographs, and personal data submitted for design or editing—especially for creative head swap requests.',
      },
      {
        heading: 'Deliverables & Revisions',
        body: 'Revisions can be requested directly inside your Customer Dashboard. Approved deliverables are marked complete and retained in your account.',
      },
    ],
  },
  refunds: {
    title: 'Refund & Cancellation Policy',
    updated: 'December 2026',
    sections: [
      {
        heading: 'Before Production Starts',
        body: 'Orders with status "Submitted" or "In Review" can be cancelled directly in your dashboard. Verified payments on cancelled unstarted orders are eligible for full refund review.',
      },
      {
        heading: 'Work In Progress',
        body: 'Once design, retouching, or document drafting is underway, partial refunds are assessed based on effort delivered and discussed via WhatsApp support.',
      },
      {
        heading: 'Third-Party Travel Tickets',
        body: 'Airline fares issued by authorized suppliers remain subject to the airline’s fare rules regarding changes and refunds.',
      },
    ],
  },
  compliance: {
    title: 'Compliance & Acceptable Use Disclosure',
    updated: 'December 2026',
    sections: [
      {
        heading: 'No Forged Official Records',
        body: 'We strictly never create, alter, or reproduce official passports, visas, driver’s licences, government IDs, bank statements, transaction histories, proof of funds, property titles, customs approvals, or airline tickets.',
      },
      {
        heading: 'Draft Templates & Checklists',
        body: 'Legal and property outputs are clearly stamped as DRAFTS and should be reviewed by a qualified professional before signing. Passport, banking, customs, and licensing services provide legitimate filing checklists and organization only.',
      },
      {
        heading: 'Assisted Travel Booking',
        body: 'Flight ticket requests never generate fictional PNRs, confirmation codes, or boarding passes. Bookings are fulfilled exclusively through authorized airline or GDS suppliers.',
      },
      {
        heading: 'Oriental Digital Services Utility Tools',
        body: 'Temporary email and SMS preview tools under /tools are provided purely for safe testing and privacy workflows. Local mailbox history is stored only in your browser and can be purged anytime.',
      },
    ],
  },
};

export function LegalView({ docKey, siteConfig, onNavigate }: LegalViewProps) {
  const active = DOCS[docKey];

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-14 sm:px-8 lg:px-12">
      <Breadcrumbs
        items={[{ label: 'Legal & Compliance' }, { label: active.title }]}
        onNavigate={(r) => onNavigate(r)}
      />

      <div className="grid gap-12 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="divide-y divide-[#2A2A2A] border-y border-[#2A2A2A]">
            {(Object.keys(DOCS) as Array<keyof typeof DOCS>).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onNavigate('legal', { legalDoc: k })}
                className={`block w-full py-3.5 text-left text-xs font-medium tracking-[0.04em] transition ${
                  docKey === k
                    ? 'text-white underline underline-offset-4'
                    : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {DOCS[k].title}
              </button>
            ))}
          </div>
        </aside>

        <article className="border border-[#2A2A2A] bg-[#121212] p-7 sm:p-12 lg:col-span-9">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3A3A3]">
            <ShieldCheck className="h-3.5 w-3.5 text-white" />
            Updated {active.updated}
          </div>
          <h1 className="mt-3 font-display text-4xl font-normal text-white">
            {active.title}
          </h1>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">
            {siteConfig.companyName} · {siteConfig.website}
          </p>

          <div className="mt-10 space-y-8">
            {active.sections.map((s, idx) => (
              <section key={s.heading} className="border-t border-[#2A2A2A] pt-6">
                <p className="font-mono text-[11px] text-[#A3A3A3]">0{idx + 1}</p>
                <h2 className="mt-1.5 font-display text-lg font-medium text-white">
                  {s.heading}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">{s.body}</p>
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
