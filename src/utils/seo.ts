import type { AppRoute, FaqItem, SiteConfig } from '../types';

const ROUTE_META: Partial<Record<AppRoute, { title: string; description: string }>> = {
  home: {
    title: 'Oriental Digital Services — I DESIGN. I EDIT. I DELIVER.',
    description:
      'AI-powered digital creative agency and automated service platform for graphic design, branding, photo editing, document preparation, and assisted flight booking.',
  },
  services: {
    title: 'Services Catalogue — Oriental Digital Services',
    description: 'Browse graphic design, corporate branding, photo editing, document prep, and assisted travel services.',
  },
  'ai-design': {
    title: 'AI Design Brief Studio — Oriental Digital Services',
    description: 'Turn project details into structured creative briefs with color palettes, layout guides, and PDF export.',
  },
  'photo-centre': {
    title: 'AI Photo Editing Centre — Oriental Digital Services',
    description: 'Studio photo editing workflows with ID photo prep, background replacement, retouching, and consent guardrails.',
  },
  'document-centre': {
    title: 'AI Document Preparation Centre — Oriental Digital Services',
    description: 'Prepare structured business documents, legal/property drafts, and legitimate application checklists.',
  },
  travel: {
    title: 'Travel & Assisted Flight Desk — Oriental Digital Services',
    description: 'Submit trackable assisted flight booking requests quoted through authorized travel suppliers.',
  },
  portfolio: {
    title: 'Portfolio — Oriental Digital Services',
    description: 'Editorial showcase of design, brand identity, photo retouching, and document formatting capabilities.',
  },
  pricing: {
    title: 'Transparent Pricing — Oriental Digital Services',
    description: 'Clear service rates in NGN with an interactive project estimator.',
  },
  about: {
    title: 'About Us — Oriental Digital Services',
    description: 'Learn about Oriental Digital Services, our workflow standards, and compliance commitments.',
  },
  support: {
    title: 'Support & FAQ — Oriental Digital Services',
    description: 'Contact Oriental Digital Services, browse FAQs, or reach WhatsApp support directly.',
  },
  tools: {
    title: 'Utility Tools — Oriental Digital Services',
    description: 'Preserved temporary email inbox and SMS preview utility tools.',
  },
  manual: {
    title: 'User & Owner Manual — Oriental Digital Services',
    description: 'How to order services, create an account, install the app, and run the website, CMS, media library and AI tools.',
  },
  legal: {
    title: 'Legal & Compliance — Oriental Digital Services',
    description: 'Privacy policy, terms of service, refund policy, and document/travel compliance disclosures.',
  },
  auth: {
    title: 'Client Portal Sign In — Oriental Digital Services',
    description: 'Sign in or create an account to track orders, documents, payments, and revisions.',
  },
  dashboard: {
    title: 'Customer Dashboard — Oriental Digital Services',
    description: 'Manage your orders, documents, bookings, invoices, notifications, and security settings.',
  },
  staff: {
    title: 'Staff Operations Desk — Oriental Digital Services',
    description: 'Fulfill assigned orders, post verified flight quotes, and track revisions.',
  },
  admin: {
    title: 'Super Admin Console — Oriental Digital Services',
    description: 'Manage services, orders, CMS settings, AI knowledge base, staff, payments, and audit logs.',
  },
  'not-found': {
    title: 'Page Not Found — Oriental Digital Services',
    description: 'The requested page could not be found.',
  },
};

function setMeta(selector: string, attr: string, content: string): void {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, content);
}

export function applyRouteSeo(params: {
  route: AppRoute;
  siteConfig: SiteConfig;
  serviceTitle?: string;
  serviceDescription?: string;
  faqs?: FaqItem[];
}): void {
  const base = ROUTE_META[params.route] ?? ROUTE_META.home!;
  const title = params.serviceTitle
    ? `${params.serviceTitle} — ${params.siteConfig.companyName}`
    : base.title.replace('Oriental Digital Services', params.siteConfig.companyName);
  const description = params.serviceDescription || base.description;

  document.title = title;
  setMeta('meta[name="description"]', 'content', description);
  const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  const origin = params.siteConfig.website?.replace(/\/+$/, '') || window.location.origin;
  if (canonical) canonical.href = `${origin}${window.location.pathname}`;
  setMeta('meta[property="og:image"]', 'content', `${origin}/og-card.png`);
  setMeta('meta[name="twitter:image"]', 'content', `${origin}/og-card.png`);
  setMeta('meta[property="og:url"]', 'content', canonical?.href || `${origin}${window.location.pathname}`);
  setMeta('meta[property="og:title"]', 'content', title);
  setMeta('meta[property="og:description"]', 'content', description);

  if (params.siteConfig.faviconUrl && /^https?:\/\//i.test(params.siteConfig.faviconUrl)) {
    const icon = document.querySelector('link[rel="icon"]');
    if (icon) icon.setAttribute('href', params.siteConfig.faviconUrl);
  }

  // Safely serialize JSON-LD without raw HTML injection
  const scriptId = 'ods-jsonld';
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }

  const graph: Array<Record<string, unknown>> = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: params.siteConfig.companyName,
      url: params.siteConfig.website,
      slogan: params.siteConfig.slogan,
      email: params.siteConfig.contactEmail,
      telephone: `+${params.siteConfig.whatsappNumber}`,
    },
  ];

  if (params.route === 'home' && params.faqs && params.faqs.length > 0) {
    graph.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: params.faqs.slice(0, 10).map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  script.textContent = JSON.stringify(graph).replace(/</g, '\\u003c');
}
