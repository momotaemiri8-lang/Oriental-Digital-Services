import { OwnerDataPanel } from './OwnerDataPanel';
import {
  Activity,
  BarChart3,
  Check,
  ClipboardList,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Globe,
  Layers,
  LogOut,
  Mail,
  Package,
  Plus,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiRequest, csvCell, downloadProtectedFile, formatNgn } from '../../services/apiClient';
import type {
  AiUsageLog,
  AppRoute,
  AuditLogItem,
  ContactInquiry,
  DocumentTemplate,
  FaqItem,
  InvoiceRecord,
  KnowledgeEntry,
  PublicUser,
  ServiceCategory,
  ServiceItem,
  ServiceOrder,
  SiteConfig,
  TestimonialItem,
} from '../../types';
import {
  AdminAiQueuePanel,
  AdminPortfolioCmsPanel,
  AdminSectionTogglesCard,
} from './AdminAiAndCmsPanels';
import {
  AdminDocumentPricingPanel,
  AdminPaymentMethodsPanel,
  AdminPaymentVerificationPanel,
  AdminWatermarkConfigPanel,
} from './AdminPaymentAndWatermarkPanels';
import { OrderFulfillmentPanel } from './OrderFulfillmentPanel';

export type AdminTab =
  | 'overview'
  | 'orders'
  | 'ai-queue'
  | 'services'
  | 'website'
  | 'documents'
  | 'watermark'
  | 'ai'
  | 'users'
  | 'inquiries'
  | 'payments'
  | 'audit'
  | 'system'
  | 'owner-data';

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'orders',
  'ai-queue',
  'services',
  'website',
  'documents',
  'watermark',
  'ai',
  'users',
  'inquiries',
  'payments',
  'audit',
  'system',
  'owner-data',
];

interface OverviewData {
  stats: {
    totalCustomers: number;
    totalStaff: number;
    totalOrders: number;
    unassignedOrders?: number;
    openOrders: number;
    completedOrders: number;
    documentsSaved: number;
    newInquiries?: number;
    totalRevenueNgn: number;
    pendingRevenueNgn: number;
    aiCallsTotal: number;
    aiErrorsTotal: number;
    activeAiRequests?: number;
    manualReviewCount?: number;
  };
  byCategory: Array<{ category: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
}

interface SystemStatusData {
  uptimeSeconds: number;
  activeSessions: number;
  storedFiles: number;
  backupsCount: number;
  integrations: {
    geminiConfigured: boolean;
    paymentProvider: string;
    liveFlights: boolean;
    emailDelivery: boolean;
    cloudStorage: boolean;
    liveSms: boolean;
  };
}

interface AdminConsoleViewProps {
  user: PublicUser;
  siteConfig: SiteConfig;
  initialTab?: string;
  onTabChange?: (tab: AdminTab) => void;
  onNavigate?: (route: AppRoute) => void;
  onRefreshBootstrap: () => Promise<void>;
  onLogout: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows.map((r) => r.map(csvCell).join(',')).join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AdminConsoleView({
  user,
  siteConfig,
  initialTab,
  onTabChange,
  onNavigate,
  onRefreshBootstrap,
  onLogout,
  onNotify,
}: AdminConsoleViewProps) {
  const isAdmin = user.role === 'admin';
  const safeInitial = VALID_ADMIN_TABS.includes(initialTab as AdminTab)
    ? (initialTab as AdminTab)
    : 'overview';
  const [tab, setTab] = useState<AdminTab>(safeInitial);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [kb, setKb] = useState<KnowledgeEntry[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [aiLogs, setAiLogs] = useState<AiUsageLog[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatusData | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  // CMS Draft
  const [configDraft, setConfigDraft] = useState<SiteConfig>(siteConfig);

  // Modals / Forms
  const [editingService, setEditingService] = useState<Partial<ServiceItem> | null>(null);
  const [confirmPlaceholderSrv, setConfirmPlaceholderSrv] = useState<ServiceItem | null>(null);
  const [placeholderComplianceAck, setPlaceholderComplianceAck] = useState(false);

  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplCat, setNewTplCat] = useState('Business Documents');
  const [newTplSummary, setNewTplSummary] = useState('');
  const [newTplClass, setNewTplClass] = useState<'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist'>('business');

  const [newKbTitle, setNewKbTitle] = useState('');
  const [newKbCat, setNewKbCat] = useState('General');
  const [newKbContent, setNewKbContent] = useState('');
  const [editingKb, setEditingKb] = useState<KnowledgeEntry | null>(null);

  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffDept, setNewStaffDept] = useState('Design Studio');
  const [newStaffPassword, setNewStaffPassword] = useState('');

  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');
  const [newFaqCat, setNewFaqCat] = useState('General');

  const [newTestiName, setNewTestiName] = useState('');
  const [newTestiRole, setNewTestiRole] = useState('');
  const [newTestiCompany, setNewTestiCompany] = useState('');
  const [newTestiQuote, setNewTestiQuote] = useState('');
  const [newTestiService, setNewTestiService] = useState('');

  const [invNotes, setInvNotes] = useState<Record<string, string>>({});
  const [paymentSubTab, setPaymentSubTab] = useState<'verify' | 'methods' | 'pricing'>('verify');

  useEffect(() => {
    setConfigDraft(siteConfig);
  }, [siteConfig]);

  useEffect(() => {
    if (initialTab && VALID_ADMIN_TABS.includes(initialTab as AdminTab)) {
      setTab(initialTab as AdminTab);
    }
  }, [initialTab]);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const loadData = useCallback(async () => {
    try {
      const [ov, ord] = await Promise.all([
        apiRequest<OverviewData>('/api/admin/overview'),
        apiRequest<{ orders: ServiceOrder[] }>('/api/admin/orders'),
      ]);
      setOverview(ov);
      setOrders(ord.orders);

      if (isAdmin) {
        const [srv, tpl, k, u, inv, aud, sc, fq, ts, inq, sys] = await Promise.all([
          apiRequest<{ services: ServiceItem[] }>('/api/admin/services'),
          apiRequest<{ templates: DocumentTemplate[] }>('/api/admin/templates'),
          apiRequest<{ knowledgeBase: KnowledgeEntry[] }>('/api/admin/knowledge'),
          apiRequest<{ users: PublicUser[] }>('/api/admin/users'),
          apiRequest<{ invoices: InvoiceRecord[] }>('/api/admin/invoices'),
          apiRequest<{ auditLogs: AuditLogItem[]; aiLogs: AiUsageLog[] }>('/api/admin/audit'),
          apiRequest<{ siteConfig: SiteConfig }>('/api/admin/site-config'),
          apiRequest<{ faqs: FaqItem[] }>('/api/admin/faqs'),
          apiRequest<{ testimonials: TestimonialItem[] }>('/api/admin/testimonials'),
          apiRequest<{ inquiries: ContactInquiry[] }>('/api/admin/inquiries'),
          apiRequest<SystemStatusData>('/api/admin/system-status'),
        ]);
        setServices(srv.services);
        setTemplates(tpl.templates);
        setKb(k.knowledgeBase);
        setUsers(u.users);
        setInvoices(inv.invoices);
        setAuditLogs(aud.auditLogs);
        setAiLogs(aud.aiLogs);
        setConfigDraft(sc.siteConfig);
        setFaqs(fq.faqs);
        setTestimonials(ts.testimonials);
        setInquiries(inq.inquiries);
        setSystemStatus(sys);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load admin console.', 'error');
    }
  }, [isAdmin, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter(
      (o) =>
        !q ||
`${o.reference} ${o.serviceTitle} ${o.customerName} ${o.customerEmail}`
          .toLowerCase()
          .includes(q)
    );
  }, [orders, orderSearch]);

  const activeOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) ?? filteredOrders[0] ?? null;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) => !q || `${u.name} ${u.email} ${u.role} ${u.department || ''}`.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter(
      (a) => !q || `${a.actorName} ${a.action} ${a.target}`.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const aiChartData = useMemo(() => {
    const map: Record<string, { feature: string; ok: number; fail: number; totalMs: number; count: number }> = {};
    for (const l of aiLogs) {
      if (!map[l.feature]) map[l.feature] = { feature: l.feature, ok: 0, fail: 0, totalMs: 0, count: 0 };
      if (l.ok) map[l.feature].ok += 1;
      else map[l.feature].fail += 1;
      map[l.feature].totalMs += l.latencyMs;
      map[l.feature].count += 1;
    }
    return Object.values(map).map((x) => ({
      feature: x.feature,
      ok: x.ok,
      fail: x.fail,
      avgMs: x.count ? Math.round(x.totalMs / x.count) : 0,
    }));
  }, [aiLogs]);

  const paidRevenueByService = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inv of invoices.filter((i) => i.status === 'paid')) {
      map[inv.serviceTitle] = (map[inv.serviceTitle] || 0) + inv.amountNgn;
    }
    return Object.entries(map).map(([service, revenue]) => ({ service, revenue }));
  }, [invoices]);

  const handleSaveServiceModal = async () => {
    if (!editingService || !editingService.title?.trim()) {
      onNotify('Service title is required.', 'error');
      return;
    }
    try {
      const payload = {
        title: editingService.title,
        category: editingService.category || 'design',
        shortDescription: editingService.shortDescription || '',
        fullDescription: editingService.fullDescription || editingService.shortDescription || '',
        priceNgn: Number(editingService.priceNgn) || 0,
        expressFeeNgn: Math.max(0, Number(editingService.expressFeeNgn) || 0),
        discountPercent: Math.min(90, Math.max(0, Number(editingService.discountPercent) || 0)),
        turnaround: editingService.turnaround || '24–48 hours',
        complianceNote: editingService.complianceNote || '',
        deliverables: Array.isArray(editingService.deliverables) ? editingService.deliverables : [],
        requiredFields: Array.isArray(editingService.requiredFields) ? editingService.requiredFields : [],
        featured: Boolean(editingService.featured),
        published: Boolean(editingService.published),
      };
      if (editingService.id) {
        const res = await apiRequest<{ service: ServiceItem }>(
`/api/admin/services/${editingService.id}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        setServices((prev) => prev.map((s) => (s.id === res.service.id ? res.service : s)));
        onNotify('Service updated', 'success');
      } else {
        const res = await apiRequest<{ service: ServiceItem }>('/api/admin/services', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setServices((prev) => [...prev, res.service]);
        onNotify('Service created', 'success');
      }
      setEditingService(null);
      await onRefreshBootstrap();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Service save failed', 'error');
    }
  };

  const handleToggleServicePublish = async (srv: ServiceItem) => {
    if (!srv.published && srv.status === 'pending_confirmation') {
      setConfirmPlaceholderSrv(srv);
      setPlaceholderComplianceAck(false);
      return;
    }
    try {
      const res = await apiRequest<{ service: ServiceItem }>(`/api/admin/services/${srv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ published: !srv.published }),
      });
      setServices((prev) => prev.map((s) => (s.id === srv.id ? res.service : s)));
      await onRefreshBootstrap();
      onNotify(res.service.published ? 'Service published' : 'Service unpublished', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Toggle failed', 'error');
    }
  };

  const handleConfirmPublishPlaceholder = async () => {
    if (!confirmPlaceholderSrv || !placeholderComplianceAck) return;
    try {
      const res = await apiRequest<{ service: ServiceItem }>(
`/api/admin/services/${confirmPlaceholderSrv.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ published: true, confirmPlaceholder: true }),
        }
      );
      setServices((prev) => prev.map((s) => (s.id === res.service.id ? res.service : s)));
      setConfirmPlaceholderSrv(null);
      await onRefreshBootstrap();
      onNotify(`${res.service.title} confirmed and published`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Confirmation failed', 'error');
    }
  };

  const navItems: Array<{ key: AdminTab; label: string; icon: typeof BarChart3; adminOnly?: boolean }> = [
    { key: 'overview', label: 'Overview', icon: BarChart3 },
    { key: 'orders', label: 'Orders', icon: Package },
    { key: 'ai-queue', label: 'AI Review Queue', icon: ShieldAlert, adminOnly: true },
    { key: 'services', label: 'Services & Pricing', icon: Layers, adminOnly: true },
    { key: 'website', label: 'Website CMS', icon: Globe, adminOnly: true },
    { key: 'documents', label: 'Templates', icon: FileText, adminOnly: true },
    { key: 'watermark', label: 'Watermark Studio', icon: ShieldAlert, adminOnly: true },
    { key: 'ai', label: 'AI & KB', icon: Sparkles, adminOnly: true },
    { key: 'users', label: 'Users & Staff', icon: Users, adminOnly: true },
    { key: 'inquiries', label: 'Inquiries', icon: Mail, adminOnly: true },
    { key: 'payments', label: 'Payments & Pricing', icon: CreditCard, adminOnly: true },
    { key: 'audit', label: 'Audit Logs', icon: Activity, adminOnly: true },
    { key: 'system', label: 'System Status', icon: Server, adminOnly: true },
    ...(user.ownerAccount
      ? [{ key: 'owner-data' as AdminTab, label: 'Owner Data Control', icon: ShieldAlert, adminOnly: true }]
      : []),
  ];

  return (
    <div className="min-h-[80vh] bg-[#0A0A0A] text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#2A2A2A] pb-8">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
            {isAdmin ? 'Super Admin Console' : 'Operations Console'}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-white sm:text-5xl">
            Studio <span className="font-bold text-[#F5D76E]">control</span>
          </h1>
          <p className="mt-0.5 text-xs text-white/60">Signed in as {user.name} ({user.role})</p>
        </div>
        <div className="flex items-center gap-2">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('staff')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3A3A3A] bg-[#121212] px-3.5 py-2 text-xs font-semibold text-white"
            >
              <ClipboardList className="h-3.5 w-3.5 text-white" />
              Staff Desk
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2A2A] bg-[#121212] px-3.5 py-2 text-xs font-semibold text-white/75 hover:text-rose-600"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-6 overflow-x-auto border-b border-[#2A2A2A]">
        {navItems
          .filter((i) => !i.adminOnly || isAdmin)
          .map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => selectTab(key)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-1 pb-3 pt-1 text-[11px] uppercase tracking-[0.14em] whitespace-nowrap transition ${
                tab === key
                  ? 'border-[#D4AF37] font-semibold text-white'
                  : 'border-transparent font-medium text-[#A3A3A3] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
      </div>

      <div className="mt-6">
        {/* OVERVIEW */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#121212] p-5">
                <p className="text-xs text-[#A3A3A3]">Total Paid Revenue</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#F5D76E]">
                  {formatNgn(overview.stats.totalRevenueNgn)}
                </p>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                <p className="text-xs text-[#A3A3A3]">Pending / Open Orders</p>
                <p className="mt-1 font-mono text-xl font-bold text-white">
                  {overview.stats.openOrders}
                </p>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                <p className="text-xs text-[#A3A3A3]">Active AI Requests</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#D4AF37]">
                  {overview.stats.activeAiRequests ?? overview.stats.aiCallsTotal}
                </p>
              </div>
              <button
                type="button"
                onClick={() => isAdmin && selectTab('ai-queue')}
                className="rounded-xl border border-[#D4AF37]/50 bg-[#181408] p-5 text-left transition hover:border-[#FACC15]"
              >
                <p className="text-xs text-[#F5D76E]">Manual Review Required</p>
                <p className="mt-1 font-mono text-xl font-bold text-[#FACC15]">
                  {overview.stats.manualReviewCount ?? 0}
                </p>
              </button>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                <p className="text-xs text-[#A3A3A3]">Total Customers</p>
                <p className="mt-1 font-mono text-xl font-bold text-white">
                  {overview.stats.totalCustomers}{' '}
                  <span className="text-xs font-normal text-[#A3A3A3]">
                    / {overview.stats.totalStaff} staff
                  </span>
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="text-sm font-bold text-[#F5D76E]">Orders by Category</h2>
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.byCategory}>
                      <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#A3A3A3' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#A3A3A3' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#121212',
                          borderColor: '#D4AF37',
                          borderRadius: '10px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Bar dataKey="count" fill="#D4AF37" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="text-sm font-bold text-[#F5D76E]">Orders by Status</h2>
                <div className="mt-4 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.byStatus}>
                      <XAxis dataKey="status" tick={{ fontSize: 10, fill: '#A3A3A3' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#A3A3A3' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#121212',
                          borderColor: '#D4AF37',
                          borderRadius: '10px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Bar dataKey="count" fill="#FACC15" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search orders..."
                  className="w-full rounded-xl border border-[#2A2A2A] bg-[#121212] py-2 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsv('oriental-orders.csv', [
                    ['Reference', 'Customer', 'Email', 'Service', 'Category', 'Status', 'Amount NGN', 'Assigned', 'Created'],
                    ...orders.map((o) => [
                      o.reference,
                      o.customerName,
                      o.customerEmail,
                      o.serviceTitle,
                      o.category,
                      o.status,
                      o.amountNgn,
                      o.assignedStaffName || '',
                      o.createdAt,
                    ]),
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3A3A3A] bg-[#121212] px-3.5 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-4">
                {filteredOrders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedOrderId(ord.id)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      ord.id === activeOrder?.id
                        ? 'border-[#D4AF37]/60 bg-[#121212] '
                        : 'border-[#2A2A2A] bg-[#121212]/70 hover:bg-[#121212]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono font-semibold text-white">{ord.reference}</span>
                      <span className="uppercase text-white/55">{ord.status.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="mt-1 text-sm font-bold">{ord.serviceTitle}</p>
                    <p className="text-xs text-white/60">
                      {ord.customerName} · {formatNgn(ord.amountNgn)}
                    </p>
                  </button>
                ))}
              </div>
              <div className="lg:col-span-8">
                {activeOrder ? (
                  <OrderFulfillmentPanel
                    key={activeOrder.id}
                    order={activeOrder}
                    isAdmin={isAdmin}
                    staffList={users}
                    onOrderUpdated={(updated) =>
                      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                    }
                    onNotify={onNotify}
                  />
                ) : (
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                    No orders to display.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SERVICES CRUD */}
        {tab === 'services' && isAdmin && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-white/65">
                Unpublished placeholders remain hidden from the public catalogue and AI assistant until explicitly confirmed.
              </p>
              <button
                type="button"
                onClick={() =>
                  setEditingService({
                    title: '',
                    category: 'design',
                    shortDescription: '',
                    fullDescription: '',
                    priceNgn: 15000,
                    turnaround: '24–48 hours',
                    deliverables: [],
                    requiredFields: [],
                    published: true,
                    featured: false,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add service
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#121212]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2A2A2A] bg-[#0A0A0A] text-white/60">
                  <tr>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A2A2A]">
                  {services.map((srv) => (
                    <tr key={srv.id}>
                      <td className="px-4 py-3 font-semibold text-white">
                        {srv.title}
                        {srv.status === 'pending_confirmation' && (
                          <span className="ml-2 rounded-xl bg-[#1C1608] px-1.5 py-0.5 font-mono text-[10px] text-[#F5D76E]">
                            Pending Owner Confirmation
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize">{srv.category}</td>
                      <td className="px-4 py-3 font-mono">{formatNgn(srv.priceNgn)}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleServicePublish(srv)}
                          className={`rounded-xl px-2 py-1 text-[11px] font-semibold ${
                            srv.published
                              ? 'bg-[#0A1F14] text-emerald-300'
                              : 'bg-[#181818] text-[#A3A3A3]'
                          }`}
                        >
                          {srv.published ? 'Published' : 'Hidden'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingService(srv)}
                          className="mr-2 text-white hover:underline"
                        >
                          <Edit3 className="inline h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/services/${srv.id}`, { method: 'DELETE' });
                            setServices((p) => p.filter((x) => x.id !== srv.id));
                            await onRefreshBootstrap();
                            onNotify('Service deleted', 'info');
                          }}
                          className="text-rose-600 hover:underline"
                        >
                          <Trash2 className="inline h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editingService && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-[#121212] p-6 shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
                    <h3 className="text-lg font-bold">
                      {editingService.id ? 'Edit Service' : 'Create Service'}
                    </h3>
                    <button type="button" onClick={() => setEditingService(null)}>
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="mt-4 space-y-3 text-xs">
                    <input
                      type="text"
                      placeholder="Service title"
                      value={editingService.title ?? ''}
                      onChange={(e) => setEditingService((p) => ({ ...p, title: e.target.value }))}
                      className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={editingService.category ?? 'design'}
                        onChange={(e) =>
                          setEditingService((p) => ({
                            ...p,
                            category: e.target.value as ServiceCategory,
                          }))
                        }
                        className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                      >
                        <option value="design">Design</option>
                        <option value="photo">Photo</option>
                        <option value="document">Document</option>
                        <option value="travel">Travel</option>
                      </select>
                      <input
                        type="number"
                        placeholder="Price (NGN)"
                        value={editingService.priceNgn ?? 0}
                        onChange={(e) =>
                          setEditingService((p) => ({ ...p, priceNgn: Number(e.target.value) }))
                        }
                        className="rounded-xl border border-[#2A2A2A] px-3 py-2 font-mono"
                      />
                      <input
                        type="text"
                        placeholder="Turnaround"
                        value={editingService.turnaround ?? ''}
                        onChange={(e) =>
                          setEditingService((p) => ({ ...p, turnaround: e.target.value }))
                        }
                        className="rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#A3A3A3]">
                          Express Priority Fee (NGN)
                        </label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Express fee (optional)"
                          value={editingService.expressFeeNgn ?? 0}
                          onChange={(e) =>
                            setEditingService((p) => ({
                              ...p,
                              expressFeeNgn: Number(e.target.value),
                            }))
                          }
                          className="w-full rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#A3A3A3]">
                          Promo Discount (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          placeholder="0 – 90%"
                          value={editingService.discountPercent ?? 0}
                          onChange={(e) =>
                            setEditingService((p) => ({
                              ...p,
                              discountPercent: Number(e.target.value),
                            }))
                          }
                          className="w-full rounded-xl border border-[#2A2A2A] bg-[#181818] px-3 py-2 font-mono text-white"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="Short description"
                      value={editingService.shortDescription ?? ''}
                      onChange={(e) =>
                        setEditingService((p) => ({ ...p, shortDescription: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2"
                    />
                    <textarea
                      rows={3}
                      placeholder="Full description"
                      value={editingService.fullDescription ?? ''}
                      onChange={(e) =>
                        setEditingService((p) => ({ ...p, fullDescription: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2"
                    />
                    <input
                      type="text"
                      placeholder="Deliverables (comma-separated)"
                      value={(editingService.deliverables ?? []).join(', ')}
                      onChange={(e) =>
                        setEditingService((p) => ({
                          ...p,
                          deliverables: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }))
                      }
                      className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2"
                    />
                    <input
                      type="text"
                      placeholder="Required intake fields (comma-separated)"
                      value={(editingService.requiredFields ?? []).join(', ')}
                      onChange={(e) =>
                        setEditingService((p) => ({
                          ...p,
                          requiredFields: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        }))
                      }
                      className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2"
                    />
                    <input
                      type="text"
                      placeholder="Compliance note (optional)"
                      value={editingService.complianceNote ?? ''}
                      onChange={(e) =>
                        setEditingService((p) => ({ ...p, complianceNote: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2"
                    />
                    <label className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={Boolean(editingService.featured)}
                        onChange={(e) =>
                          setEditingService((p) => ({ ...p, featured: e.target.checked }))
                        }
                      />
                      Featured on homepage
                    </label>
                  </div>
                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingService(null)}
                      className="rounded-xl border border-[#2A2A2A] px-4 py-2 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveServiceModal()}
                      className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                    >
                      Save service
                    </button>
                  </div>
                </div>
              </div>
            )}

            {confirmPlaceholderSrv && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                <div className="w-full max-w-md rounded-xl bg-[#121212] p-6 shadow-xl">
                  <div className="flex items-start gap-2.5 text-[#F5D76E]">
                    <ShieldAlert className="h-5 w-5 shrink-0" />
                    <div>
                      <h3 className="text-base font-bold text-white">
                        Confirm placeholder scope before publishing
                      </h3>
                      <p className="mt-1 text-xs text-white/70">
                        You are about to publish <strong>{confirmPlaceholderSrv.title}</strong>. Verify its title, description, price, and compliance rules strictly represent legitimate authorized services.
                      </p>
                    </div>
                  </div>
                  <label className="mt-4 flex items-center gap-2 text-xs font-medium text-white">
                    <input
                      type="checkbox"
                      checked={placeholderComplianceAck}
                      onChange={(e) => setPlaceholderComplianceAck(e.target.checked)}
                    />
                    I confirm this service scope is accurate and compliant.
                  </label>
                  <div className="mt-5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmPlaceholderSrv(null)}
                      className="rounded-xl border border-[#2A2A2A] px-4 py-2 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!placeholderComplianceAck}
                      onClick={() => void handleConfirmPublishPlaceholder()}
                      className="rounded-xl bg-amber-800 hover:bg-amber-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Confirm &amp; Publish
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* WEBSITE CMS */}
        {tab === 'website' && isAdmin && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
              <h2 className="text-base font-bold">Brand, Hero, Bank Details &amp; Social Links</h2>
              <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Company Name"
                  value={configDraft.companyName}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, companyName: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Slogan"
                  value={configDraft.slogan}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, slogan: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="WhatsApp digits (e.g. 2347068128334)"
                  value={configDraft.whatsappNumber}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="email"
                  placeholder="Contact Email"
                  value={configDraft.contactEmail}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, contactEmail: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Hero Title"
                  value={configDraft.heroTitle}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Announcement Banner (optional)"
                  value={configDraft.announcement}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, announcement: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Bank Name"
                  value={configDraft.bankDetails?.bankName ?? ''}
                  onChange={(e) =>
                    setConfigDraft((p) => ({
                      ...p,
                      bankDetails: {
                        bankName: e.target.value,
                        accountName: p.bankDetails?.accountName ?? '',
                        accountNumber: p.bankDetails?.accountNumber ?? '',
                        instructions: p.bankDetails?.instructions ?? '',
                      },
                    }))
                  }
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Account Name & Number"
                  value={configDraft.bankDetails?.accountNumber ?? ''}
                  onChange={(e) =>
                    setConfigDraft((p) => ({
                      ...p,
                      bankDetails: {
                        bankName: p.bankDetails?.bankName ?? '',
                        accountName: p.bankDetails?.accountName ?? configDraft.companyName,
                        accountNumber: e.target.value,
                        instructions: p.bankDetails?.instructions ?? '',
                      },
                    }))
                  }
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Logo URL (https://...)"
                  value={configDraft.logoUrl ?? ''}
                  onChange={(e) => setConfigDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={configDraft.animationsEnabled}
                    onChange={(e) =>
                      setConfigDraft((p) => ({ ...p, animationsEnabled: e.target.checked }))
                    }
                  />
                  Enable UI animations
                </label>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/admin/site-config', {
                    method: 'PATCH',
                    body: JSON.stringify(configDraft),
                  });
                  await onRefreshBootstrap();
                  onNotify('Site settings saved', 'success');
                }}
                className="mt-4 rounded-xl bg-[#FACC15] px-5 py-2 text-xs font-semibold text-[#0A0A0A]"
              >
                Save Website Settings
              </button>
            </div>

            {/* Extended Hero, About, Currency, Socials, Maintenance & Section Visibility Toggles */}
            <AdminSectionTogglesCard
              configDraft={configDraft}
              setConfigDraft={setConfigDraft}
              onSave={async () => {
                await apiRequest('/api/admin/site-config', {
                  method: 'PATCH',
                  body: JSON.stringify(configDraft),
                });
                await onRefreshBootstrap();
                onNotify('Extended CMS settings saved', 'success');
              }}
              onNotify={onNotify}
            />

            {/* Dynamic Portfolio / Case Studies CRUD */}
            <AdminPortfolioCmsPanel
              onRefreshBootstrap={onRefreshBootstrap}
              onNotify={onNotify}
            />

            {/* FAQs CRUD */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
              <h2 className="text-base font-bold">FAQs</h2>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                <input
                  type="text"
                  placeholder="Question"
                  value={newFaqQ}
                  onChange={(e) => setNewFaqQ(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newFaqCat}
                  onChange={(e) => setNewFaqCat(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ faq: FaqItem }>('/api/admin/faqs', {
                      method: 'POST',
                      body: JSON.stringify({ question: newFaqQ, answer: newFaqA, category: newFaqCat }),
                    });
                    setFaqs((p) => [...p, res.faq]);
                    setNewFaqQ('');
                    setNewFaqA('');
                    await onRefreshBootstrap();
                    onNotify('FAQ added', 'success');
                  }}
                  className="rounded-xl bg-[#FACC15] px-3 py-2 font-semibold text-[#0A0A0A]"
                >
                  Add FAQ
                </button>
                <input
                  type="text"
                  placeholder="Answer"
                  value={newFaqA}
                  onChange={(e) => setNewFaqA(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-4"
                />
              </div>
              <ul className="mt-4 space-y-2 text-xs">
                {faqs.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3"
                  >
                    <div>
                      <p className="font-bold">{f.question}</p>
                      <p className="text-white/65">{f.answer}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/faqs/${f.id}`, { method: 'DELETE' });
                        setFaqs((p) => p.filter((x) => x.id !== f.id));
                        await onRefreshBootstrap();
                      }}
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Verified Testimonials CRUD */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
              <h2 className="text-base font-bold">Verified Client Testimonials</h2>
              <p className="mt-1 text-xs text-white/55">
                Only genuine verified testimonials appear publicly on the homepage.
              </p>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                <input
                  type="text"
                  placeholder="Client name"
                  value={newTestiName}
                  onChange={(e) => setNewTestiName(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Role"
                  value={newTestiRole}
                  onChange={(e) => setNewTestiRole(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Company"
                  value={newTestiCompany}
                  onChange={(e) => setNewTestiCompany(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Service used"
                  value={newTestiService}
                  onChange={(e) => setNewTestiService(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Verified client quote"
                  value={newTestiQuote}
                  onChange={(e) => setNewTestiQuote(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-3"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ testimonial: TestimonialItem }>(
                      '/api/admin/testimonials',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          clientName: newTestiName,
                          role: newTestiRole,
                          company: newTestiCompany,
                          quote: newTestiQuote,
                          serviceUsed: newTestiService,
                          verified: true,
                        }),
                      }
                    );
                    setTestimonials((p) => [res.testimonial, ...p]);
                    setNewTestiName('');
                    setNewTestiRole('');
                    setNewTestiCompany('');
                    setNewTestiService('');
                    setNewTestiQuote('');
                    await onRefreshBootstrap();
                    onNotify('Verified testimonial published', 'success');
                  }}
                  className="rounded-xl bg-[#FACC15] px-3 py-2 font-semibold text-[#0A0A0A]"
                >
                  Publish
                </button>
              </div>
              <ul className="mt-4 space-y-2 text-xs">
                {testimonials.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3"
                  >
                    <div>
                      <p className="font-bold">
                        {t.clientName} {t.company ? `· ${t.company}` : ''}
                      </p>
                      <p className="italic text-white/70">"{t.quote}"</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/testimonials/${t.id}`, { method: 'DELETE' });
                        setTestimonials((p) => p.filter((x) => x.id !== t.id));
                        await onRefreshBootstrap();
                      }}
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* DOCUMENT TEMPLATES */}
        {tab === 'documents' && isAdmin && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
              <h2 className="text-base font-bold">Add Document Template</h2>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                <input
                  type="text"
                  placeholder="Template title"
                  value={newTplTitle}
                  onChange={(e) => setNewTplTitle(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newTplCat}
                  onChange={(e) => setNewTplCat(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <select
                  value={newTplClass}
                  onChange={(e) =>
                    setNewTplClass(
                      e.target.value as 'business' | 'draft_legal' | 'draft_property' | 'assistance_checklist'
                    )
                  }
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                >
                  <option value="business">Business</option>
                  <option value="draft_legal">Draft Legal</option>
                  <option value="draft_property">Draft Property</option>
                  <option value="assistance_checklist">Checklist</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ template: DocumentTemplate }>(
                      '/api/admin/templates',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          title: newTplTitle,
                          category: newTplCat,
                          summary: newTplSummary,
                          classification: newTplClass,
                          requiresReview:
                            newTplClass === 'draft_legal' || newTplClass === 'draft_property',
                          fields: [
                            { key: 'partyName', label: 'Primary Name / Company', type: 'text', required: true },
                            { key: 'details', label: 'Key Details & Terms', type: 'textarea', required: true },
                          ],
                        }),
                      }
                    );
                    setTemplates((p) => [...p, res.template]);
                    setNewTplTitle('');
                    setNewTplSummary('');
                    await onRefreshBootstrap();
                    onNotify('Template created', 'success');
                  }}
                  className="rounded-xl bg-[#FACC15] px-3 py-2 font-semibold text-[#0A0A0A]"
                >
                  Add Template
                </button>
                <input
                  type="text"
                  placeholder="Short summary"
                  value={newTplSummary}
                  onChange={(e) => setNewTplSummary(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-4"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#121212] p-4 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{t.category}</p>
                    <p className="mt-0.5 text-sm font-bold">{t.title}</p>
                    <p className="text-white/60">{t.summary}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ template: DocumentTemplate }>(
`/api/admin/templates/${t.id}`,
                          { method: 'PATCH', body: JSON.stringify({ active: !t.active }) }
                        );
                        setTemplates((p) => p.map((x) => (x.id === t.id ? res.template : x)));
                        await onRefreshBootstrap();
                      }}
                      className={`rounded-xl px-2 py-1 font-semibold ${
                        t.active ? 'bg-[#0A1F14] text-emerald-300' : 'bg-[#181818] text-[#A3A3A3]'
                      }`}
                    >
                      {t.active ? 'Active' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/templates/${t.id}`, { method: 'DELETE' });
                        setTemplates((p) => p.filter((x) => x.id !== t.id));
                        await onRefreshBootstrap();
                      }}
                      className="text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI & KNOWLEDGE BASE */}
        {/* AI OPERATIONS & MANUAL INTERVENTION QUEUE */}
        {tab === 'ai-queue' && isAdmin && (
          <AdminAiQueuePanel
            siteConfig={configDraft}
            onRefreshBootstrap={onRefreshBootstrap}
            onNotify={onNotify}
            onQueueChanged={() => void loadData()}
          />
        )}

        {tab === 'ai' && isAdmin && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Assistant Control</h2>
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={configDraft.aiAssistantEnabled}
                      onChange={async (e) => {
                        const next = e.target.checked;
                        setConfigDraft((p) => ({ ...p, aiAssistantEnabled: next }));
                        await apiRequest('/api/admin/site-config', {
                          method: 'PATCH',
                          body: JSON.stringify({ aiAssistantEnabled: next }),
                        });
                        await onRefreshBootstrap();
                        onNotify(next ? 'AI Assistant enabled' : 'AI Assistant paused', 'info');
                      }}
                    />
                    {configDraft.aiAssistantEnabled ? 'Enabled' : 'Paused'}
                  </label>
                </div>
                <textarea
                  rows={5}
                  value={configDraft.aiSystemInstructions}
                  onChange={(e) =>
                    setConfigDraft((p) => ({ ...p, aiSystemInstructions: e.target.value }))
                  }
                  placeholder="Extra tone or workflow guidance for the assistant..."
                  className="mt-3 w-full rounded-xl border border-[#2A2A2A] p-3 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/api/admin/site-config', {
                      method: 'PATCH',
                      body: JSON.stringify({ aiSystemInstructions: configDraft.aiSystemInstructions }),
                    });
                    onNotify('Assistant instructions saved', 'success');
                  }}
                  className="mt-2 rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                >
                  Save instructions
                </button>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="text-base font-bold">AI Latency &amp; Errors by Feature</h2>
                <div className="mt-4 h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={aiChartData}>
                      <XAxis dataKey="feature" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="ok" name="Success" fill="#16A34A" />
                      <Bar dataKey="fail" name="Errors" fill="#E11D48" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
              <h2 className="text-base font-bold">Knowledge Base</h2>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                <input
                  type="text"
                  placeholder="Entry title"
                  value={newKbTitle}
                  onChange={(e) => setNewKbTitle(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-2"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newKbCat}
                  onChange={(e) => setNewKbCat(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest<{ entry: KnowledgeEntry }>('/api/admin/knowledge', {
                      method: 'POST',
                      body: JSON.stringify({ title: newKbTitle, category: newKbCat, content: newKbContent }),
                    });
                    setKb((p) => [res.entry, ...p]);
                    setNewKbTitle('');
                    setNewKbContent('');
                    onNotify('Knowledge entry added', 'success');
                  }}
                  className="rounded-xl bg-[#FACC15] px-3 py-2 font-semibold text-[#0A0A0A]"
                >
                  Add entry
                </button>
                <textarea
                  rows={2}
                  placeholder="Guidance content..."
                  value={newKbContent}
                  onChange={(e) => setNewKbContent(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2 sm:col-span-4"
                />
              </div>

              <div className="mt-4 space-y-2">
                {kb.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-xs"
                  >
                    {editingKb?.id === entry.id ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editingKb.title}
                          onChange={(e) => setEditingKb({ ...editingKb, title: e.target.value })}
                          className="w-full rounded-xl border bg-[#121212] px-2 py-1"
                        />
                        <textarea
                          rows={3}
                          value={editingKb.content}
                          onChange={(e) => setEditingKb({ ...editingKb, content: e.target.value })}
                          className="w-full rounded-xl border bg-[#121212] p-2"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiRequest<{ entry: KnowledgeEntry }>(
`/api/admin/knowledge/${entry.id}`,
                                { method: 'PATCH', body: JSON.stringify(editingKb) }
                              );
                              setKb((p) => p.map((x) => (x.id === entry.id ? res.entry : x)));
                              setEditingKb(null);
                              onNotify('KB entry updated', 'success');
                            }}
                            className="rounded-xl bg-[#FACC15] px-3 py-1 text-[#0A0A0A]"
                          >
                            Save
                          </button>
                          <button type="button" onClick={() => setEditingKb(null)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-bold">
                            {entry.title}{' '}
                            <span className="font-normal text-white/50">· {entry.category}</span>
                          </p>
                          <p className="mt-0.5 text-white/70">{entry.content}</p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <button type="button" onClick={() => setEditingKb(entry)} className="text-white">
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/knowledge/${entry.id}`, { method: 'DELETE' });
                              setKb((p) => p.filter((x) => x.id !== entry.id));
                            }}
                            className="text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* USERS & STAFF */}
        {tab === 'users' && isAdmin && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
              <h2 className="text-base font-bold">Add Staff Member</h2>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-5">
                <input
                  type="text"
                  placeholder="Full name"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="email"
                  placeholder="Work email"
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="text"
                  placeholder="Department"
                  value={newStaffDept}
                  onChange={(e) => setNewStaffDept(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <input
                  type="password"
                  placeholder="Password (min 10 chars)"
                  value={newStaffPassword}
                  onChange={(e) => setNewStaffPassword(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-2"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await apiRequest<{ user: PublicUser }>('/api/admin/staff', {
                        method: 'POST',
                        body: JSON.stringify({
                          name: newStaffName,
                          email: newStaffEmail,
                          department: newStaffDept,
                          password: newStaffPassword,
                          role: 'staff',
                        }),
                      });
                      setUsers((p) => [res.user, ...p]);
                      setNewStaffName('');
                      setNewStaffEmail('');
                      setNewStaffPassword('');
                      onNotify('Staff account created', 'success');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Failed', 'error');
                    }
                  }}
                  className="rounded-xl bg-[#FACC15] px-3 py-2 font-semibold text-[#0A0A0A]"
                >
                  Create staff
                </button>
              </div>
            </div>

            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name, email, role, or department..."
              className="w-full max-w-sm rounded-xl border border-[#2A2A2A] bg-[#121212] px-3 py-2 text-xs"
            />

            <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#121212]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2A2A2A] bg-[#0A0A0A] text-white/60">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role / Dept</th>
                    <th className="px-4 py-3">MFA</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A2A2A]">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{u.name}</p>
                        <p className="text-white/55">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 capitalize">
                        {u.role} {u.department ? `· ${u.department}` : ''}
                      </td>
                      <td className="px-4 py-3">{u.mfaEnabled ? 'On' : 'Off'}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={u.id === user.id}
                          onClick={async () => {
                            const res = await apiRequest<{ user: PublicUser }>(
`/api/admin/users/${u.id}`,
                              { method: 'PATCH', body: JSON.stringify({ active: !u.active }) }
                            );
                            setUsers((p) => p.map((x) => (x.id === u.id ? res.user : x)));
                            onNotify(
                              res.user.active ? 'Account reactivated' : 'Account deactivated & sessions revoked',
                              'info'
                            );
                          }}
                          className={`rounded-xl px-2 py-1 text-[11px] font-semibold disabled:opacity-40 ${
                            u.active ? 'bg-[#0A1F14] text-emerald-300' : 'bg-[#220D10] text-rose-200'
                          }`}
                        >
                          {u.active ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* INQUIRIES */}
        {tab === 'inquiries' && isAdmin && (
          <div className="space-y-3">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#2A2A2A] bg-[#121212] p-5 text-xs"
              >
                <div className="max-w-2xl">
                  <p className="font-bold text-white text-sm">{inq.subject}</p>
                  <p className="mt-0.5 text-white/60">
                    {inq.name} · {inq.email} {inq.phone ? `· ${inq.phone}` : ''}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-white/80">{inq.message}</p>
                </div>
                <select
                  value={inq.status}
                  onChange={async (e) => {
                    const res = await apiRequest<{ inquiry: ContactInquiry }>(
`/api/admin/inquiries/${inq.id}`,
                      { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) }
                    );
                    setInquiries((p) => p.map((x) => (x.id === inq.id ? res.inquiry : x)));
                    onNotify('Inquiry updated', 'success');
                  }}
                  className="rounded-xl border border-[#2A2A2A] px-3 py-1.5 font-semibold"
                >
                  <option value="new">New</option>
                  <option value="replied">Replied</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            ))}
            {inquiries.length === 0 && (
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                No contact inquiries yet.
              </div>
            )}
          </div>
        )}

        {/* WATERMARK CONFIGURATION STUDIO */}
        {tab === 'watermark' && isAdmin && (
          <AdminWatermarkConfigPanel
            onRefreshBootstrap={onRefreshBootstrap}
            onNotify={onNotify}
          />
        )}

        {/* PAYMENTS & PRICING MANAGEMENT CENTRE */}
        {tab === 'payments' && isAdmin && (
          <div className="space-y-6">
            {/* Sub-tab bar */}
            <div className="flex flex-wrap gap-2 border-b border-[#2A2A2A] pb-3">
              {[
                { key: 'verify' as const, label: 'Payment Verification Queue' },
                { key: 'methods' as const, label: 'Payment Methods Manager' },
                { key: 'pricing' as const, label: 'Document Pricing & Trials' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setPaymentSubTab(s.key)}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold transition ${
                    paymentSubTab === s.key
                      ? 'border-[#FACC15] bg-[#FACC15] text-[#0A0A0A]'
                      : 'border-[#2A2A2A] bg-[#121212] text-[#A3A3A3] hover:border-[#D4AF37]/60 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {paymentSubTab === 'verify' && (
              <div className="space-y-6">
                {paidRevenueByService.length > 0 && (
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                    <h2 className="text-sm font-bold text-[#F5D76E]">Verified Paid Revenue by Service</h2>
                    <div className="mt-4 h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={paidRevenueByService}>
                          <XAxis dataKey="service" tick={{ fontSize: 10, fill: '#A3A3A3' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#A3A3A3' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#121212',
                              borderColor: '#D4AF37',
                              color: '#FFFFFF',
                            }}
                          />
                          <Bar dataKey="revenue" fill="#D4AF37" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                <AdminPaymentVerificationPanel
                  onChanged={() => void loadData()}
                  onNotify={onNotify}
                />
              </div>
            )}

            {paymentSubTab === 'methods' && (
              <AdminPaymentMethodsPanel
                onRefreshBootstrap={onRefreshBootstrap}
                onNotify={onNotify}
              />
            )}

            {paymentSubTab === 'pricing' && (
              <AdminDocumentPricingPanel
                templates={templates}
                onTemplatesChange={setTemplates}
                onRefreshBootstrap={onRefreshBootstrap}
                onNotify={onNotify}
              />
            )}
          </div>
        )}

        {/* AUDIT LOGS */}
        {tab === 'owner-data' && user.ownerAccount && <OwnerDataPanel />}
        {tab === 'audit' && isAdmin && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter audit logs..."
                className="w-full max-w-sm rounded-xl border border-[#2A2A2A] bg-[#121212] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  downloadCsv('oriental-audit-logs.csv', [
                    ['Timestamp', 'Actor', 'Role', 'Action', 'Target'],
                    ...auditLogs.map((a) => [a.createdAt, a.actorName, a.actorRole, a.action, a.target]),
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3A3A3A] bg-[#121212] px-3.5 py-2 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#121212]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#2A2A2A] bg-[#0A0A0A] text-white/60">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A2A2A]">
                  {filteredAudit.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-white/55">
                        {new Date(a.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5">{a.actorName}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-white">{a.action}</td>
                      <td className="px-4 py-2.5 text-white/70">{a.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SYSTEM STATUS */}
        {tab === 'system' && isAdmin && systemStatus && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
              <p className="text-xs text-white/55">Server Uptime</p>
              <p className="mt-1 font-mono text-2xl font-bold">{systemStatus.uptimeSeconds}s</p>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
              <p className="text-xs text-white/55">Active Sessions</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {systemStatus.activeSessions}
              </p>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
              <p className="text-xs text-white/55">Stored Files</p>
              <p className="mt-1 font-mono text-2xl font-bold">{systemStatus.storedFiles}</p>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
              <p className="text-xs text-white/55">Rotating Backups</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                {systemStatus.backupsCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 md:col-span-2 lg:col-span-4">
              <h2 className="text-sm font-bold">Integration Readiness</h2>
              <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                {[
                  ['Gemini AI', systemStatus.integrations.geminiConfigured ? 'Connected' : 'Pending GEMINI_API_KEY'],
                  ['Payment Gateway', systemStatus.integrations.paymentProvider === 'paystack' ? 'Paystack Live' : 'Manual Bank Verification'],
                  ['Flight GDS / Duffel', systemStatus.integrations.liveFlights ? 'Connected' : 'Assisted Desk Mode'],
                  ['Transactional Email', systemStatus.integrations.emailDelivery ? 'Resend Live' : 'Pending RESEND_API_KEY'],
                  ['Object Storage', systemStatus.integrations.cloudStorage ? 'Cloud Configured' : 'Private Local Disk'],
                  ['SMS Inbox', systemStatus.integrations.liveSms ? 'Live Provider' : 'Preview Notice Mode'],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3">
                    <p className="text-white/55">{label}</p>
                    <p className="mt-0.5 font-semibold text-white">{val}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
