import type { AppRoute, ServiceCategory } from '../types';

export interface ParsedRoute {
  route: AppRoute;
  category?: ServiceCategory | 'all';
  serviceSlug?: string;
  subTab?: string;
  legalDoc?: 'privacy' | 'terms' | 'refunds' | 'compliance';
}

const VALID_CATEGORIES = new Set<ServiceCategory | 'all'>([
  'all',
  'design',
  'photo',
  'document',
  'travel',
]);

const VALID_LEGAL = new Set(['privacy', 'terms', 'refunds', 'compliance']);

export function parsePathname(pathname: string, search = ''): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/' || clean === '/home') return { route: 'home' };

  if (clean === '/services') {
    const rawCat = params.get('category') as ServiceCategory | 'all' | null;
    const category = rawCat && VALID_CATEGORIES.has(rawCat) ? rawCat : 'all';
    return { route: 'services', category };
  }

  if (clean.startsWith('/services/')) {
    const slug = decodeURIComponent(clean.slice('/services/'.length));
    if (slug && !slug.includes('/')) {
      return { route: 'service-detail', serviceSlug: slug };
    }
  }

  if (clean === '/ai-design') return { route: 'ai-design' };
  if (clean === '/photo-centre') return { route: 'photo-centre' };
  if (clean === '/document-centre') return { route: 'document-centre' };
  if (clean === '/travel') return { route: 'travel' };
  if (clean === '/portfolio') return { route: 'portfolio' };
  if (clean === '/pricing') return { route: 'pricing' };
  if (clean === '/about') return { route: 'about' };
  if (clean === '/support') return { route: 'support' };
  if (clean === '/tools') return { route: 'tools' };
  if (clean === '/manual') return { route: 'manual' };

  if (clean === '/legal') return { route: 'legal', legalDoc: 'privacy' };
  if (clean.startsWith('/legal/')) {
    const doc = clean.slice('/legal/'.length);
    if (VALID_LEGAL.has(doc)) {
      return { route: 'legal', legalDoc: doc as 'privacy' | 'terms' | 'refunds' | 'compliance' };
    }
  }

  if (clean === '/auth' || clean === '/login' || clean === '/register') {
    return {
      route: 'auth',
      subTab: clean === '/register' ? 'register' : params.get('reset') ? 'reset' : undefined,
    };
  }

  if (clean === '/dashboard' || clean.startsWith('/dashboard/')) {
    const subTab = clean.slice('/dashboard/'.length) || 'overview';
    return { route: 'dashboard', subTab };
  }

  if (clean === '/staff' || clean.startsWith('/staff/')) {
    const subTab = clean.slice('/staff/'.length) || 'queue';
    return { route: 'staff', subTab };
  }

  if (clean === '/admin' || clean.startsWith('/admin/')) {
    const subTab = clean.slice('/admin/'.length) || 'overview';
    return { route: 'admin', subTab };
  }

  return { route: 'not-found' };
}

export function buildPath(
  route: AppRoute,
  options?: {
    category?: ServiceCategory | 'all';
    serviceSlug?: string;
    subTab?: string;
    legalDoc?: 'privacy' | 'terms' | 'refunds' | 'compliance';
  }
): string {
  switch (route) {
    case 'home':
      return '/';
    case 'services':
      return options?.category && options.category !== 'all'
        ? `/services?category=${encodeURIComponent(options.category)}`
        : '/services';
    case 'service-detail':
      return options?.serviceSlug ? `/services/${encodeURIComponent(options.serviceSlug)}` : '/services';
    case 'ai-design':
      return '/ai-design';
    case 'photo-centre':
      return '/photo-centre';
    case 'document-centre':
      return '/document-centre';
    case 'travel':
      return '/travel';
    case 'portfolio':
      return '/portfolio';
    case 'pricing':
      return '/pricing';
    case 'about':
      return '/about';
    case 'support':
      return '/support';
    case 'tools':
      return '/tools';
    case 'manual':
      return '/manual';
    case 'legal':
      return `/legal/${options?.legalDoc || 'privacy'}`;
    case 'auth':
      return '/auth';
    case 'dashboard':
      return options?.subTab && options.subTab !== 'overview'
        ? `/dashboard/${options.subTab}`
        : '/dashboard';
    case 'staff':
      return options?.subTab && options.subTab !== 'queue'
        ? `/staff/${options.subTab}`
        : '/staff';
    case 'admin':
      return options?.subTab && options.subTab !== 'overview'
        ? `/admin/${options.subTab}`
        : '/admin';
    default:
      return '/';
  }
}
