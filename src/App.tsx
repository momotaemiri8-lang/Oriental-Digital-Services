import { setMediaLibrary } from './assets/media';
import { AlertCircle, Check, Info } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AuthView } from './components/ods/AuthView';
import { ErrorBoundary } from './components/ods/ErrorBoundary';
import { FloatingWidgets } from './components/ods/FloatingWidgets';
import { InstallPrompt } from './components/ods/InstallPrompt';
import { Footer } from './components/ods/Footer';
import { Header } from './components/ods/Header';
import { HomeView } from './components/ods/HomeView';
import { NotFoundView } from './components/ods/NotFoundView';
import { ServiceDetailView, ServicesCatalogueView } from './components/ods/ServicesView';
import { DashboardSkeleton, PageSkeleton } from './components/ods/Skeletons';
import { AboutView, PortfolioView, PricingView, SupportView } from './components/ods/StaticPages';
import { apiRequest, setAuthToken } from './services/apiClient';
import type {
  AppRoute,
  BootstrapPayload,
  PublicUser,
  ServiceCategory,
} from './types';
import { buildPath, parsePathname } from './utils/router';
import { applyRouteSeo } from './utils/seo';

// Route-level code splitting for heavy studios, tools, and authenticated consoles
const AiDesignStudioView = lazy(() =>
  import('./components/ods/AiDesignStudioView').then((m) => ({ default: m.AiDesignStudioView }))
);
const PhotoEditingCentreView = lazy(() =>
  import('./components/ods/PhotoEditingCentreView').then((m) => ({
    default: m.PhotoEditingCentreView,
  }))
);
const DocumentCentreView = lazy(() =>
  import('./components/ods/DocumentCentreView').then((m) => ({ default: m.DocumentCentreView }))
);
const TravelDeskView = lazy(() =>
  import('./components/ods/TravelDeskView').then((m) => ({ default: m.TravelDeskView }))
);
const OdsToolsView = lazy(() =>
  import('./components/ods/OdsToolsView').then((m) => ({ default: m.OdsToolsView }))
);
const ManualView = lazy(() =>
  import('./components/ods/ManualView').then((m) => ({ default: m.ManualView }))
);
const LegalView = lazy(() =>
  import('./components/ods/LegalView').then((m) => ({ default: m.LegalView }))
);
const CustomerDashboardView = lazy(() =>
  import('./components/ods/CustomerDashboardView').then((m) => ({
    default: m.CustomerDashboardView,
  }))
);
const StaffDeskView = lazy(() =>
  import('./components/ods/StaffDeskView').then((m) => ({ default: m.StaffDeskView }))
);
const AdminConsoleView = lazy(() =>
  import('./components/ods/AdminConsoleView').then((m) => ({ default: m.AdminConsoleView }))
);

type ToastState = { message: string; tone: 'success' | 'error' | 'info' } | null;

export default function App() {
  const initialParsed =
    typeof window !== 'undefined'
      ? parsePathname(window.location.pathname, window.location.search)
      : { route: 'home' as AppRoute };

  const [bootstrap, setBootstrap] = useState<BootstrapPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [route, setRoute] = useState<AppRoute>(initialParsed.route);
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory | 'all'>(
    initialParsed.category ?? 'all'
  );
  const [activeServiceSlug, setActiveServiceSlug] = useState<string>(
    initialParsed.serviceSlug ?? ''
  );
  const [subTab, setSubTab] = useState<string | undefined>(initialParsed.subTab);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | 'refunds' | 'compliance'>(
    initialParsed.legalDoc ?? 'privacy'
  );

  const [user, setUser] = useState<PublicUser | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const [chatOpenSignal, setChatOpenSignal] = useState(0);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const fetchBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapPayload>('/api/public/bootstrap');
      setMediaLibrary(data.mediaLibrary);
      setBootstrap(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load platform data.');
    }
  }, []);

  // Hydrate persisted HttpOnly session cookie on boot (quietly ignore 401)
  useEffect(() => {
    void fetchBootstrap();
    apiRequest<{ user: PublicUser }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, [fetchBootstrap]);

  // Listen to browser back / forward navigation
  useEffect(() => {
    const onPop = () => {
      const parsed = parsePathname(window.location.pathname, window.location.search);
      setRoute(parsed.route);
      if (parsed.category) setServiceCategory(parsed.category);
      if (parsed.serviceSlug !== undefined) setActiveServiceSlug(parsed.serviceSlug);
      setSubTab(parsed.subTab);
      if (parsed.legalDoc) setLegalDoc(parsed.legalDoc);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleNavigate = useCallback(
    (
      target: AppRoute,
      options?: {
        category?: ServiceCategory | 'all';
        serviceSlug?: string;
        subTab?: string;
        legalDoc?: 'privacy' | 'terms' | 'refunds' | 'compliance';
        replace?: boolean;
      }
    ) => {
      let resolvedRoute: AppRoute = target;
      const nextCategory = options?.category ?? (target === 'services' ? 'all' : serviceCategory);
      const nextSlug = options?.serviceSlug ?? activeServiceSlug;
      const nextSubTab = options?.subTab;
      const nextLegal = options?.legalDoc ?? legalDoc;

      if ((target === 'dashboard' || target === 'staff' || target === 'admin') && !user) {
        resolvedRoute = 'auth';
      } else if (target === 'admin' && user && user.role !== 'admin') {
        resolvedRoute = user.role === 'staff' ? 'staff' : 'dashboard';
      } else if (target === 'staff' && user && user.role === 'customer') {
        resolvedRoute = 'dashboard';
      }

      if (options?.category) setServiceCategory(options.category);
      if (options?.serviceSlug !== undefined) setActiveServiceSlug(options.serviceSlug);
      if (options?.legalDoc) setLegalDoc(options.legalDoc);
      setSubTab(nextSubTab);
      setRoute(resolvedRoute);

      const url = buildPath(resolvedRoute, {
        category: nextCategory,
        serviceSlug: nextSlug,
        subTab: nextSubTab,
        legalDoc: nextLegal,
      });
      if (window.location.pathname + window.location.search !== url) {
        if (options?.replace) window.history.replaceState(null, '', url);
        else window.history.pushState(null, '', url);
      }

      if (!options?.replace) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [user, serviceCategory, activeServiceSlug, legalDoc]
  );

  // Sync dynamic SEO title, meta description, OG tags, and JSON-LD schema
  useEffect(() => {
    if (!bootstrap) return;
    const activeService =
      route === 'service-detail'
        ? bootstrap.services.find((s) => s.slug === activeServiceSlug)
        : undefined;
    applyRouteSeo({
      route,
      siteConfig: bootstrap.siteConfig,
      serviceTitle: activeService?.title,
      serviceDescription: activeService?.shortDescription,
      faqs: bootstrap.faqs,
    });
  }, [bootstrap, route, activeServiceSlug]);

  // Redirect protected routes to auth once session check resolves
  useEffect(() => {
    if (!authChecked) return;
    if (!user && (route === 'dashboard' || route === 'staff' || route === 'admin')) {
      setRoute('auth');
      window.history.replaceState(null, '', '/auth');
    } else if (user && route === 'admin' && user.role !== 'admin') {
      const fallback: AppRoute = user.role === 'staff' ? 'staff' : 'dashboard';
      setRoute(fallback);
      window.history.replaceState(null, '', buildPath(fallback));
    } else if (user && route === 'staff' && user.role === 'customer') {
      setRoute('dashboard');
      window.history.replaceState(null, '', '/dashboard');
    }
  }, [authChecked, user, route]);

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    handleNavigate('home', { replace: true });
    notify('Signed out', 'info');
  }, [handleNavigate, notify]);

  if (loadError && !bootstrap) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0A0A0A] p-6 text-center text-white">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5D76E]">
          Oriental Digital Services
        </h1>
        <p className="mt-2 text-sm text-[#A3A3A3]">{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchBootstrap()}
          className="mt-6 rounded-full bg-[#FACC15] px-6 py-2.5 text-sm font-bold text-[#0A0A0A] transition hover:bg-[#FDE047]"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-white">
        <PageSkeleton />
      </div>
    );
  }

  const {
    siteConfig,
    services,
    portfolioItems = [],
    documentTemplates,
    faqs,
    testimonials,
    adminClaimed,
    adminSetupCodeRequired,
    features,
  } = bootstrap;

  const activeService =
    services.find((s) => s.slug === activeServiceSlug) ?? (route === 'service-detail' ? undefined : services[0]);

  const authInitialMode: 'login' | 'register' | 'reset' | undefined =
    subTab === 'register' || subTab === 'reset' ? subTab : undefined;

  return (
    <div
      data-animations={siteConfig.animationsEnabled ? 'on' : 'off'}
      className="flex min-h-screen flex-col bg-[#0A0A0A] text-white"
    >
      <Header
        route={route}
        user={user}
        companyName={siteConfig.companyName}
        logoUrl={siteConfig.logoUrl}
        onNavigate={handleNavigate}
      />

      {siteConfig.maintenanceMode && (
        <div
          role="status"
          className="border-b border-[#D4AF37]/40 bg-[#181408] px-4 py-2.5 text-center text-xs font-medium text-[#F5D76E]"
        >
          <span className="font-bold text-[#FACC15]">Notice:</span>{' '}
          {siteConfig.maintenanceMessage?.trim() ||
            'Scheduled maintenance is currently in progress. Orders remain open and our team will respond promptly.'}
        </div>
      )}

      <main id="main-content" className="flex-1 focus:outline-none" tabIndex={-1}>
        <ErrorBoundary>
          <Suspense
            fallback={
              route === 'dashboard' || route === 'staff' || route === 'admin' ? (
                <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
                  <DashboardSkeleton />
                </div>
              ) : (
                <PageSkeleton />
              )
            }
          >
            {route === 'home' && (
              <HomeView
                siteConfig={siteConfig}
                services={services}
                portfolioItems={portfolioItems}
                faqs={faqs}
                testimonials={testimonials}
                onOpenChat={() => setChatOpenSignal((n) => n + 1)}
                onNavigate={handleNavigate}
              />
            )}

            {route === 'services' && (
              <ServicesCatalogueView
                key={serviceCategory}
                services={services}
                initialCategory={serviceCategory}
                onNavigate={handleNavigate}
              />
            )}

            {route === 'service-detail' &&
              (activeService ? (
                <ServiceDetailView
                  service={activeService}
                  allServices={services}
                  siteConfig={siteConfig}
                  user={user}
                  onNavigate={handleNavigate}
                  onNotify={notify}
                />
              ) : (
                <NotFoundView onNavigate={handleNavigate} />
              ))}

            {route === 'ai-design' && (
              <AiDesignStudioView
                services={services}
                user={user}
                onNavigate={handleNavigate}
                onNotify={notify}
              />
            )}

            {route === 'photo-centre' && (
              <PhotoEditingCentreView
                services={services}
                user={user}
                onNavigate={handleNavigate}
                onNotify={notify}
              />
            )}

            {route === 'document-centre' && (
              <DocumentCentreView
                templates={documentTemplates}
                siteConfig={siteConfig}
                user={user}
                onNavigate={handleNavigate}
                onNotify={notify}
              />
            )}

            {route === 'travel' && (
              <TravelDeskView
                services={services}
                siteConfig={siteConfig}
                user={user}
                liveFlightsEnabled={features?.liveFlightsEnabled}
                onNavigate={handleNavigate}
                onNotify={notify}
              />
            )}

            {route === 'portfolio' && (
              <PortfolioView portfolioItems={portfolioItems} onNavigate={handleNavigate} />
            )}

            {route === 'pricing' && (
              <PricingView services={services} siteConfig={siteConfig} onNavigate={handleNavigate} />
            )}

            {route === 'about' && <AboutView siteConfig={siteConfig} />}

            {route === 'support' && <SupportView siteConfig={siteConfig} faqs={faqs} />}

            {route === 'tools' && <OdsToolsView />}
            {route === 'manual' && <ManualView />}

            {route === 'legal' && (
              <LegalView
                docKey={legalDoc}
                siteConfig={siteConfig}
                onNavigate={handleNavigate}
              />
            )}

            {route === 'auth' && (
              <AuthView
                siteConfig={siteConfig}
                adminClaimed={adminClaimed}
                adminSetupCodeRequired={adminSetupCodeRequired}
                initialMode={authInitialMode}
                onAuthSuccess={(signedInUser, claimed) => {
                  setUser(signedInUser);
                  if (claimed) void fetchBootstrap();
                  notify(`Welcome, ${signedInUser.name}`, 'success');
                }}
                onNavigate={handleNavigate}
              />
            )}

            {route === 'dashboard' && user && (
              <CustomerDashboardView
                user={user}
                siteConfig={siteConfig}
                initialTab={subTab}
                onlinePaymentsEnabled={features?.onlinePaymentsEnabled}
                onTabChange={(nextTab) => {
                  setSubTab(nextTab);
                  window.history.replaceState(null, '', buildPath('dashboard', { subTab: nextTab }));
                }}
                onUserUpdate={setUser}
                onLogout={handleLogout}
                onNavigate={handleNavigate}
                onNotify={notify}
              />
            )}

            {route === 'staff' && user && (user.role === 'staff' || user.role === 'admin') && (
              <StaffDeskView
                user={user}
                onNavigate={handleNavigate}
                onLogout={handleLogout}
                onNotify={notify}
              />
            )}

            {route === 'admin' && user && user.role === 'admin' && (
              <AdminConsoleView
                user={user}
                siteConfig={siteConfig}
                initialTab={subTab}
                onTabChange={(nextTab) => {
                  setSubTab(nextTab);
                  window.history.replaceState(null, '', buildPath('admin', { subTab: nextTab }));
                }}
                onNavigate={handleNavigate}
                onRefreshBootstrap={fetchBootstrap}
                onLogout={handleLogout}
                onNotify={notify}
              />
            )}

            {route === 'not-found' && <NotFoundView onNavigate={handleNavigate} />}
          </Suspense>
        </ErrorBoundary>
      </main>

      <Footer siteConfig={siteConfig} onNavigate={handleNavigate} />
      <InstallPrompt />

      <FloatingWidgets
        siteConfig={siteConfig}
        currentRoute={route}
        user={user}
        openSignal={chatOpenSignal}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border px-5 py-3 text-xs font-semibold shadow-2xl ${
            toast.tone === 'error'
              ? 'border-rose-500/60 bg-rose-950 text-rose-100'
              : 'border-[#D4AF37]/50 bg-[#121212] text-white'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-3.5 w-3.5 text-rose-300" />
          ) : toast.tone === 'info' ? (
            <Info className="h-3.5 w-3.5 text-[#FACC15]" />
          ) : (
            <Check className="h-3.5 w-3.5 text-[#FACC15]" />
          )}
          <span className="whitespace-nowrap">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
