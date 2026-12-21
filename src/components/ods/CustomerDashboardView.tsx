import { NotificationOptIn, useBrowserAlerts } from './NotificationOptIn';
import {
  Bell,
  Check,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Monitor,
  Package,
  Plane,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  apiRequest,
  buildWhatsAppUrl,
  downloadProtectedDocumentPdf,
  downloadProtectedFile,
  formatNgn,
  uploadRealFile,
} from '../../services/apiClient';
import type {
  AppRoute,
  CustomerDocument,
  DocumentPaymentStatus,
  InvoiceRecord,
  NotificationItem,
  OrderStatus,
  PublicUser,
  ServiceOrder,
  SessionInfo,
  SiteConfig,
} from '../../types';
import { downloadReceiptPdf } from '../../utils/pdf';

function docPriceTotal(doc: CustomerDocument, includeOptional = false): number {
  const base = Math.max(0, Math.round(Number(doc.priceNgn) || 0));
  const disc = Math.min(90, Math.max(0, Number(doc.discountPercent) || 0));
  const discounted = Math.round(base * (1 - disc / 100));
  const opt = includeOptional || doc.optionalFeeApplied
    ? Math.max(0, Math.round(Number(doc.optionalFeeNgn) || 0))
    : 0;
  return discounted + opt;
}

function getPaymentStatusBadge(status?: DocumentPaymentStatus): { label: string; cls: string } {
  switch (status) {
    case 'confirmed':
      return { label: 'Confirmed', cls: 'border-emerald-500/40 bg-[#0A1F14] text-emerald-300' };
    case 'pending_verification':
      return { label: 'Pending Verification', cls: 'border-amber-400/50 bg-[#1C1608] text-[#FACC15]' };
    case 'rejected':
      return { label: 'Rejected', cls: 'border-rose-500/40 bg-[#220D10] text-rose-200' };
    case 'more_info_required':
      return { label: 'More Info Required', cls: 'border-orange-400/40 bg-[#241509] text-orange-200' };
    case 'free':
      return { label: 'Free', cls: 'border-sky-400/40 bg-[#0B1B26] text-sky-200' };
    default:
      return { label: 'Unpaid', cls: 'border-[#3A3A3A] bg-[#181818] text-[#D4D4D4]' };
  }
}

export type DashTab =
  | 'overview'
  | 'orders'
  | 'documents'
  | 'bookings'
  | 'payments'
  | 'notifications'
  | 'settings';

const TIMELINE_STEPS: OrderStatus[] = ['submitted', 'in_review', 'in_progress', 'completed'];

interface CustomerDashboardViewProps {
  user: PublicUser;
  siteConfig: SiteConfig;
  initialTab?: string;
  onlinePaymentsEnabled?: boolean;
  onTabChange?: (tab: DashTab) => void;
  onUserUpdate: (u: PublicUser) => void;
  onLogout: () => void;
  onNavigate: (route: AppRoute) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const VALID_TABS: DashTab[] = [
  'overview',
  'orders',
  'documents',
  'bookings',
  'payments',
  'notifications',
  'settings',
];

export function CustomerDashboardView({
  user,
  siteConfig,
  initialTab,
  onlinePaymentsEnabled = false,
  onTabChange,
  onUserUpdate,
  onLogout,
  onNavigate,
  onNotify,
}: CustomerDashboardViewProps) {
  const safeInitial = VALID_TABS.includes(initialTab as DashTab)
    ? (initialTab as DashTab)
    : 'overview';
  const [tab, setTab] = useState<DashTab>(safeInitial);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  useBrowserAlerts(true);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [docSearch, setDocSearch] = useState('');
  const [docClassFilter, setDocClassFilter] = useState<string>('all');
  const [docPayFilter, setDocPayFilter] = useState<string>('all');

  // Active order, doc preview, edit & payment modal
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const [revisionInput, setRevisionInput] = useState('');
  const [previewDoc, setPreviewDoc] = useState<CustomerDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<CustomerDocument | null>(null);
  const [editDocTitle, setEditDocTitle] = useState('');
  const [editDocContent, setEditDocContent] = useState('');

  const [payingDoc, setPayingDoc] = useState<CustomerDocument | null>(null);
  const [payMethodId, setPayMethodId] = useState('');
  const [payApplyOpt, setPayApplyOpt] = useState(false);
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payProofFile, setPayProofFile] = useState<{ id: string; name: string } | null>(null);
  const [uploadingDocProof, setUploadingDocProof] = useState(false);
  const [submittingDocPay, setSubmittingDocPay] = useState(false);

  // Payments
  const [proofRef, setProofRef] = useState<Record<string, string>>({});
  const [proofNote, setProofNote] = useState<Record<string, string>>({});
  const [proofFileIds, setProofFileIds] = useState<Record<string, { id: string; name: string }>>({});
  const [uploadingProofFor, setUploadingProofFor] = useState<string | null>(null);

  // Profile / Security / MFA / Privacy
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpAuthUri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [disableMfaPassword, setDisableMfaPassword] = useState('');
  const [disableMfaCode, setDisableMfaCode] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  useEffect(() => {
    if (initialTab && VALID_TABS.includes(initialTab as DashTab)) {
      setTab(initialTab as DashTab);
    }
  }, [initialTab]);

  const selectTab = (next: DashTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, dRes, iRes, nRes, sRes] = await Promise.all([
        apiRequest<{ orders: ServiceOrder[] }>('/api/orders'),
        apiRequest<{ documents: CustomerDocument[] }>('/api/documents'),
        apiRequest<{ invoices: InvoiceRecord[] }>('/api/invoices'),
        apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
        apiRequest<{ sessions: SessionInfo[] }>('/api/auth/sessions'),
      ]);
      setOrders(oRes.orders);
      setDocuments(dRes.documents);
      setInvoices(iRes.invoices);
      setNotifications(nRes.notifications);
      setSessions(sRes.sessions);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return `${o.reference} ${o.serviceTitle} ${o.category}`.toLowerCase().includes(q);
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const activePaymentMethods = useMemo(
    () => (siteConfig.paymentMethods || []).filter((m) => m.active),
    [siteConfig.paymentMethods]
  );

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (docClassFilter !== 'all' && d.classification !== docClassFilter) return false;
      const pStatus = d.paymentStatus || 'unpaid';
      if (docPayFilter !== 'all' && pStatus !== docPayFilter) return false;
      if (!q) return true;
      return `${d.title} ${d.category}`.toLowerCase().includes(q);
    });
  }, [documents, docSearch, docClassFilter, docPayFilter]);

  const bookings = useMemo(() => orders.filter((o) => o.category === 'travel'), [orders]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const selectedOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) ?? filteredOrders[0] ?? null;

  const chartData = useMemo(() => {
    const counts: Record<string, number> = { design: 0, photo: 0, document: 0, travel: 0 };
    for (const o of orders) counts[o.category] = (counts[o.category] || 0) + 1;
    return Object.entries(counts).map(([name, total]) => ({ name, total }));
  }, [orders]);

  // Actions
  const handleSendMessage = async (orderId: string) => {
    if (!messageInput.trim()) return;
    const res = await apiRequest<{ order: ServiceOrder }>(`/api/orders/${orderId}/message`, {
      method: 'POST',
      body: JSON.stringify({ text: messageInput }),
    });
    setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
    setMessageInput('');
    onNotify('Message sent', 'success');
  };

  const handleRequestRevision = async (orderId: string) => {
    if (!revisionInput.trim()) return;
    const res = await apiRequest<{ order: ServiceOrder }>(`/api/orders/${orderId}/revision`, {
      method: 'POST',
      body: JSON.stringify({ note: revisionInput }),
    });
    setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
    setRevisionInput('');
    onNotify('Revision requested', 'success');
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await apiRequest<{ order: ServiceOrder }>(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
      });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      onNotify('Order cancelled', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot cancel order', 'error');
    }
  };

  const handleApprove = async (orderId: string) => {
    const res = await apiRequest<{ order: ServiceOrder }>(`/api/orders/${orderId}/approve`, {
      method: 'POST',
    });
    setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
    onNotify('Delivery approved', 'success');
  };

  const handleSaveDocEdit = async () => {
    if (!editingDoc) return;
    try {
      const res = await apiRequest<{ document: CustomerDocument }>(
`/api/documents/${editingDoc.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ title: editDocTitle, content: editDocContent }),
        }
      );
      setDocuments((prev) => prev.map((d) => (d.id === editingDoc.id ? res.document : d)));
      setEditingDoc(null);
      onNotify('Document updated', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDuplicateDoc = async (doc: CustomerDocument) => {
    try {
      const res = await apiRequest<{ document: CustomerDocument }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: `${doc.title} (Copy)`,
          category: doc.category,
          classification: doc.classification,
          content: doc.content,
          disclaimer: doc.disclaimer,
        }),
      });
      setDocuments((prev) => [res.document, ...prev]);
      onNotify('Document duplicated', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Duplicate failed', 'error');
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    try {
      await apiRequest(`/api/documents/${docId}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      onNotify('Document removed', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const openPayDocModal = (doc: CustomerDocument) => {
    setPayingDoc(doc);
    setPayMethodId(doc.paymentMethodId || activePaymentMethods[0]?.id || '');
    setPayApplyOpt(Boolean(doc.optionalFeeApplied));
    setPayRef(doc.paymentRef || '');
    setPayNote(doc.paymentProofNote || '');
    setPayProofFile(null);
  };

  const handleUploadDocProof = async (file: File) => {
    setUploadingDocProof(true);
    try {
      const stored = await uploadRealFile(file, { kind: 'payment_proof' });
      setPayProofFile({ id: stored.id, name: stored.name });
      onNotify('Receipt uploaded securely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingDocProof(false);
    }
  };

  const handleSubmitDocPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDoc) return;
    const method = activePaymentMethods.find((m) => m.id === payMethodId) ?? activePaymentMethods[0];
    if (!method) {
      onNotify('No active payment method available.', 'error');
      return;
    }
    if (method.requiresProof && !payRef.trim()) {
      onNotify('Enter your transaction reference.', 'error');
      return;
    }
    setSubmittingDocPay(true);
    try {
      const res = await apiRequest<{ document: CustomerDocument; invoice: InvoiceRecord }>(
        `/api/documents/${payingDoc.id}/submit-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentMethodId: method.id,
            paymentRef: payRef.trim(),
            paymentNote: payNote.trim(),
            proofFileId: payProofFile?.id,
            applyOptionalFee: payApplyOpt,
          }),
        }
      );
      setDocuments((prev) => prev.map((d) => (d.id === res.document.id ? res.document : d)));
      setInvoices((prev) => {
        const exists = prev.some((i) => i.id === res.invoice.id);
        return exists ? prev.map((i) => (i.id === res.invoice.id ? res.invoice : i)) : [res.invoice, ...prev];
      });
      setPayingDoc(null);
      onNotify('Payment submitted — awaiting admin verification.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Payment submission failed', 'error');
    } finally {
      setSubmittingDocPay(false);
    }
  };

  const handleUploadProofFile = async (invId: string, file: File) => {
    setUploadingProofFor(invId);
    try {
      const stored = await uploadRealFile(file, { kind: 'payment_proof' });
      setProofFileIds((prev) => ({ ...prev, [invId]: { id: stored.id, name: stored.name } }));
      onNotify('Payment proof file attached', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Proof upload failed', 'error');
    } finally {
      setUploadingProofFor(null);
    }
  };

  const handleSubmitProof = async (invId: string) => {
    const ref = (proofRef[invId] ?? '').trim();
    if (!ref) {
      onNotify('Enter a transfer reference first', 'error');
      return;
    }
    try {
      const res = await apiRequest<{ invoice: InvoiceRecord }>(
`/api/invoices/${invId}/submit-proof`,
        {
          method: 'POST',
          body: JSON.stringify({
            proofReference: ref,
            paymentNote: proofNote[invId] || '',
            proofFileId: proofFileIds[invId]?.id,
          }),
        }
      );
      setInvoices((prev) => prev.map((i) => (i.id === invId ? res.invoice : i)));
      onNotify('Payment proof submitted for verification', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    }
  };

  const handleOnlinePay = async (invoiceId: string) => {
    try {
      const res = await apiRequest<{ authorizationUrl: string }>('/api/payments/initialize', {
        method: 'POST',
        body: JSON.stringify({ invoiceId }),
      });
      if (res.authorizationUrl) {
        window.location.assign(res.authorizationUrl);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not start online checkout', 'error');
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleDeleteNotification = async (id: string) => {
    await apiRequest(`/api/notifications/${id}`, { method: 'DELETE' });
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    onNotify('All notifications marked read', 'success');
  };

  const handleRevokeSession = async (id: string) => {
    try {
      await apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      onNotify('Session revoked', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not revoke session', 'error');
    }
  };

  const handleExportMyData = async () => {
    try {
      const data = await apiRequest<unknown>('/api/auth/export-data');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'oriental-my-data.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Personal data export downloaded', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const navItems: Array<{ key: DashTab; label: string; icon: typeof Package; badge?: number }> = [
    { key: 'overview', label: 'Overview', icon: Package },
    { key: 'orders', label: 'Orders', icon: Package, badge: orders.length },
    { key: 'documents', label: 'My Documents', icon: FileText, badge: documents.length },
    { key: 'bookings', label: 'Bookings', icon: Plane, badge: bookings.length },
    { key: 'payments', label: 'Payments', icon: CreditCard },
    { key: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  const bank = siteConfig.bankDetails;

  return (
    <div className="min-h-[80vh] bg-[#0A0A0A] text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#2A2A2A] pb-8">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">Customer Workspace</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-white sm:text-5xl">
            Welcome back, <span className="font-bold text-[#F5D76E]">{user.name}</span>
          </h1>
          <p className="mt-0.5 text-xs text-white/60">
            {user.email} · {user.mfaEnabled ? 'MFA Active' : 'Standard Auth'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A] hover:bg-[#FDE047]"
          >
            New order
          </button>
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
        {navItems.map(({ key, label, icon: Icon, badge }) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 pt-1 text-[11px] uppercase tracking-[0.14em] transition whitespace-nowrap ${
              tab === key
                ? 'border-[#D4AF37] font-semibold text-white'
                : 'border-transparent font-medium text-[#A3A3A3] hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
            {typeof badge === 'number' && badge > 0 && (
              <span
                className={`rounded-xl px-1.5 py-0.5 font-mono text-[10px] ${
                  tab === key ? 'bg-[#FACC15] text-[#0A0A0A]' : 'bg-[#181818] text-[#D4D4D4] hover:text-white'
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-8 rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
          Loading your workspace...
        </div>
      ) : (
        <div className="mt-6">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                  <p className="text-xs text-white/55">Total Orders</p>
                  <p className="mt-1 font-mono text-2xl font-bold">{orders.length}</p>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                  <p className="text-xs text-white/55">Saved Documents</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-white">{documents.length}</p>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                  <p className="text-xs text-white/55">Travel Requests</p>
                  <p className="mt-1 font-mono text-2xl font-bold">{bookings.length}</p>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5">
                  <p className="text-xs text-white/55">Unread Updates</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#F5D76E]">{unreadCount}</p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 lg:col-span-7">
                  <h2 className="text-sm font-bold text-white">Requests by Department</h2>
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="total" fill="#D4AF37" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl bg-[#181818] p-6 text-white lg:col-span-5">
                  <p className="font-mono text-xs uppercase tracking-wider text-slate-200/65">
                    Quick Launch
                  </p>
                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('ai-design')}
                      className="block w-full rounded-xl bg-[#121212]/10 px-4 py-3 text-left text-xs font-semibold hover:bg-[#121212]/15"
                    >
                      Open AI Design Studio →
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('photo-centre')}
                      className="block w-full rounded-xl bg-[#121212]/10 px-4 py-3 text-left text-xs font-semibold hover:bg-[#121212]/15"
                    >
                      Open AI Photo Editing Centre →
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('document-centre')}
                      className="block w-full rounded-xl bg-[#121212]/10 px-4 py-3 text-left text-xs font-semibold hover:bg-[#121212]/15"
                    >
                      Generate Document Draft →
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('travel')}
                      className="block w-full rounded-xl bg-[#121212]/10 px-4 py-3 text-left text-xs font-semibold hover:bg-[#121212]/15"
                    >
                      Request Assisted Flight Quote →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order ref or service..."
                    className="w-full rounded-xl border border-[#2A2A2A] bg-[#121212] py-2 pl-8 pr-3 text-xs"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] bg-[#121212] px-3 py-2 text-xs font-medium"
                >
                  <option value="all">All statuses</option>
                  <option value="submitted">Submitted</option>
                  <option value="in_review">In review</option>
                  <option value="in_progress">In progress</option>
                  <option value="revision_requested">Revision requested</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-4">
                  {filteredOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderId(ord.id)}
                      className={`w-full rounded-xl border p-4 text-left transition ${
                        ord.id === selectedOrder?.id
                          ? 'border-[#D4AF37]/60 bg-[#121212] '
                          : 'border-[#2A2A2A] bg-[#121212]/70 hover:bg-[#121212]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-white">
                          {ord.reference}
                        </span>
                        <span className="text-[10px] font-semibold uppercase text-white/55">
                          {ord.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-white">{ord.serviceTitle}</p>
                      <p className="mt-0.5 text-xs text-white/60">{formatNgn(ord.amountNgn)}</p>
                    </button>
                  ))}
                  {filteredOrders.length === 0 && (
                    <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 text-center text-xs text-white/55">
                      No orders found.
                    </div>
                  )}
                </div>

                <div className="lg:col-span-8">
                  {selectedOrder ? (
                    <div className="space-y-5 rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2A2A2A] pb-4">
                        <div>
                          <p className="font-mono text-xs text-white">{selectedOrder.reference}</p>
                          <h3 className="mt-1 text-xl font-bold">{selectedOrder.serviceTitle}</h3>
                          <p className="text-xs text-white/60">
                            {formatNgn(selectedOrder.amountNgn)} · Created{' '}
                            {new Date(selectedOrder.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {['submitted', 'in_review'].includes(selectedOrder.status) && (
                            <button
                              type="button"
                              onClick={() => void handleCancelOrder(selectedOrder.id)}
                              className="rounded-xl border border-rose-500/40 bg-[#220D10] px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-[#220D10]"
                            >
                              Cancel request
                            </button>
                          )}
                          {selectedOrder.status !== 'completed' &&
                            selectedOrder.status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={() => void handleApprove(selectedOrder.id)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve delivery
                              </button>
                            )}
                        </div>
                      </div>

                      {/* Visual Status Timeline */}
                      {selectedOrder.status !== 'cancelled' && (
                        <div className="grid grid-cols-4 gap-2">
                          {TIMELINE_STEPS.map((st, idx) => {
                            const activeIdx =
                              selectedOrder.status === 'revision_requested'
                                ? 2
                                : TIMELINE_STEPS.indexOf(selectedOrder.status);
                            const reached = idx <= activeIdx;
                            return (
                              <div key={st} className="text-center">
                                <div
                                  className={`h-1.5 rounded-full ${
                                    reached ? 'bg-[#181818]' : 'bg-[#2A2A2A]'
                                  }`}
                                />
                                <p
                                  className={`mt-1.5 text-[10px] font-semibold capitalize ${
                                    reached ? 'text-white' : 'text-white/40'
                                  }`}
                                >
                                  {st.replace(/_/g, ' ')}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {selectedOrder.deliverableSummary && (
                        <div className="rounded-xl border border-emerald-500/35 bg-[#0A1F14] p-3 text-xs text-emerald-300">
                          <strong>Delivery note:</strong> {selectedOrder.deliverableSummary}
                        </div>
                      )}

                      {/* Attachments & Deliverables */}
                      {selectedOrder.attachments.length > 0 && (
                        <div>
                          <p className="text-xs font-bold text-white">Files &amp; Deliverables</p>
                          <ul className="mt-2 space-y-1.5">
                            {selectedOrder.attachments.map((att) => (
                              <li
                                key={att.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs"
                              >
                                <span className="truncate font-medium">
                                  {att.name}{' '}
                                  <span className="text-white/45">
                                    ({att.kind === 'deliverable' ? 'Deliverable' : 'Upload'})
                                  </span>
                                </span>
                                {att.fileId ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void downloadProtectedFile(att.fileId!, att.name).catch((e) =>
                                        onNotify(e instanceof Error ? e.message : 'Download failed', 'error')
                                      )
                                    }
                                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-white hover:underline"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    Download
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-white/40">Metadata only</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Messages */}
                      <div>
                        <p className="text-xs font-bold text-white">Order Conversation</p>
                        <div className="mt-2 max-h-52 space-y-2 overflow-y-auto rounded-xl border border-[#2A2A2A] p-3">
                          {selectedOrder.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`rounded-xl p-2.5 text-xs ${
                                m.senderRole === 'customer'
                                  ? 'bg-[#0A0A0A]'
                                  : 'bg-[#181818] text-white'
                              }`}
                            >
                              <p className="font-semibold">
                                {m.senderName}{' '}
                                <span className="font-normal text-white/45">
                                  · {new Date(m.createdAt).toLocaleString()}
                                </span>
                              </p>
                              <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>
                            </div>
                          ))}
                        </div>
                        <div className="mt-2 flex gap-2">
                          <input
                            type="text"
                            value={messageInput}
                            onChange={(e) => setMessageInput(e.target.value)}
                            placeholder="Send a message to our desk..."
                            className="flex-1 rounded-xl border border-[#2A2A2A] px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSendMessage(selectedOrder.id)}
                            className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                          >
                            Send
                          </button>
                        </div>
                      </div>

                      {selectedOrder.status !== 'cancelled' && (
                        <div className="border-t border-[#2A2A2A] pt-4">
                          <p className="text-xs font-bold text-white">Request a revision</p>
                          <div className="mt-2 flex gap-2">
                            <input
                              type="text"
                              value={revisionInput}
                              onChange={(e) => setRevisionInput(e.target.value)}
                              placeholder="Describe exact adjustments needed..."
                              className="flex-1 rounded-xl border border-[#2A2A2A] px-3 py-2 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRequestRevision(selectedOrder.id)}
                              className="rounded-xl border border-[#3A3A3A] px-4 py-2 text-xs font-semibold text-white"
                            >
                              Request
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                      Select an order to view timeline, files, and messages.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENTS VAULT (AI DOCUMENTS TRIAL-TO-PAID TRACKER) */}
          {tab === 'documents' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Search AI documents..."
                    className="w-full rounded-xl border border-[#2A2A2A] bg-[#121212] py-2 pl-8 pr-3 text-xs text-white"
                  />
                </div>
                <select
                  value={docPayFilter}
                  onChange={(e) => setDocPayFilter(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] bg-[#121212] px-3 py-2 text-xs font-medium text-white"
                >
                  <option value="all">All Payment Statuses</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="pending_verification">Pending Verification</option>
                  <option value="confirmed">Confirmed (Clean Ready)</option>
                  <option value="rejected">Rejected</option>
                  <option value="more_info_required">More Info Required</option>
                </select>
                <select
                  value={docClassFilter}
                  onChange={(e) => setDocClassFilter(e.target.value)}
                  className="rounded-xl border border-[#2A2A2A] bg-[#121212] px-3 py-2 text-xs font-medium text-white"
                >
                  <option value="all">All types</option>
                  <option value="business">Business</option>
                  <option value="draft_legal">Draft Legal</option>
                  <option value="draft_property">Draft Property</option>
                  <option value="assistance_checklist">Checklist</option>
                </select>
                <button
                  type="button"
                  onClick={() => onNavigate('document-centre')}
                  className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#0A0A0A] hover:bg-[#FDE047]"
                >
                  Generate new trial
                </button>
              </div>

              <div className="space-y-3">
                {filteredDocs.map((doc) => {
                  const pStatus = doc.paymentStatus || 'unpaid';
                  const badge = getPaymentStatusBadge(pStatus);
                  const isCleanReady = pStatus === 'confirmed';
                  const amountDue = docPriceTotal(doc);
                  const canPay = !isCleanReady && pStatus !== 'pending_verification';
                  const safeSlug = doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 42) || 'document';

                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5 transition hover:border-[#D4AF37]/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[10px]">
                            <span className="font-mono uppercase tracking-[0.12em] text-[#D4AF37]">
                              {doc.category}
                            </span>
                            <span className="text-white/30">·</span>
                            <span className="font-mono text-white/50">v{doc.version ?? 1}</span>
                            <span className="text-white/30">·</span>
                            <span className="text-white/50">
                              {new Date(doc.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <h3 className="mt-1 font-display text-lg font-bold text-white">
                            {doc.title}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs text-white/60">
                            {doc.content}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-[0.08em]">
                          <span className={`rounded border px-2.5 py-1 font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span
                            className={`rounded border px-2.5 py-1 font-semibold ${
                              isCleanReady
                                ? 'border-emerald-500/40 bg-[#0A1F14] text-emerald-300'
                                : 'border-[#2A2A2A] bg-[#0A0A0A] text-[#A3A3A3]'
                            }`}
                          >
                            {isCleanReady ? 'Final: Ready' : 'Final: Awaiting Payment'}
                          </span>
                        </div>
                      </div>

                      {/* Metadata row */}
                      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#222] pt-3 text-xs sm:grid-cols-4">
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                            Trial Sample
                          </p>
                          <p className="mt-0.5 font-semibold text-white">
                            Watermarked PDF Ready
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                            Clean Copy Price
                          </p>
                          <p className="mt-0.5 font-mono font-bold text-[#F5D76E]">
                            {amountDue > 0 ? formatNgn(amountDue) : 'Standard'}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                            Payment Method
                          </p>
                          <p className="mt-0.5 font-medium text-white/80">
                            {doc.paymentMethodName || 'Not selected'}
                          </p>
                        </div>
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                            Payment Ref
                          </p>
                          <p className="mt-0.5 font-mono text-white/80 truncate">
                            {doc.paymentRef || '—'}
                          </p>
                        </div>
                      </div>

                      {doc.adminVerificationNote && (
                        <div className="mt-3 rounded border border-[#D4AF37]/40 bg-[#1C1608] px-3 py-2 text-xs text-[#F5D76E]">
                          <strong>Admin Note:</strong> {doc.adminVerificationNote}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#222] pt-3">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-semibold text-white hover:border-[#D4AF37]/60"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadProtectedDocumentPdf(
                              doc.id,
                              'trial',
                              `${safeSlug}-TRIAL-SAMPLE.pdf`
                            ).catch((e) => onNotify(e instanceof Error ? e.message : 'Download failed', 'error'))
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-[#220D10] px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-[#2F1317]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Trial PDF
                        </button>
                        {isCleanReady && (
                          <button
                            type="button"
                            onClick={() =>
                              void downloadProtectedDocumentPdf(
                                doc.id,
                                'clean',
                                `${safeSlug}-CLEAN-FINAL.pdf`
                              ).catch((e) => onNotify(e instanceof Error ? e.message : 'Download failed', 'error'))
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-[11px] font-bold text-[#0A0A0A] hover:bg-emerald-400"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download Clean PDF
                          </button>
                        )}
                        {canPay && (
                          <button
                            type="button"
                            onClick={() => openPayDocModal(doc)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] px-3.5 py-1.5 text-[11px] font-bold text-[#0A0A0A] hover:bg-[#FDE047]"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            {pStatus === 'rejected' || pStatus === 'more_info_required'
                              ? 'Resubmit Payment Proof'
                              : `Pay / Submit Proof (${formatNgn(amountDue)})`}
                          </button>
                        )}
                        {!isCleanReady && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDoc(doc);
                              setEditDocTitle(doc.title);
                              setEditDocContent(doc.content);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#2A2A2A] px-2.5 py-1.5 text-[11px] font-semibold text-white/80 hover:text-white"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDuplicateDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#2A2A2A] px-2.5 py-1.5 text-[11px] font-semibold text-white/80 hover:text-white"
                        >
                          <Copy className="h-3 w-3" />
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(doc.id)}
                          className="ml-auto inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold text-rose-400 hover:bg-[#220D10]"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filteredDocs.length === 0 && (
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                    No AI documents match this view yet. Generate a free trial sample from the AI Document Centre.
                  </div>
                )}
              </div>

              {/* Document Preview Modal */}
              {previewDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                  <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#D4AF37]/50 bg-[#121212] p-6 shadow-2xl">
                    <div className="flex items-start justify-between border-b border-[#2A2A2A] pb-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
                          {previewDoc.paymentStatus === 'confirmed'
                            ? 'Verified Clean Final Copy'
                            : 'TRIAL SAMPLE — Unpaid Preview'}
                        </p>
                        <h3 className="mt-1 font-display text-xl font-bold text-white">
                          {previewDoc.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(null)}
                        className="text-white/50 hover:text-white"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="relative mt-4 overflow-hidden border border-[#2A2A2A] bg-[#0A0A0A] p-6">
                      {previewDoc.paymentStatus !== 'confirmed' && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-around overflow-hidden"
                        >
                          {[0, 1].map((i) => (
                            <div
                              key={i}
                              style={{ transform: 'rotate(-36deg)' }}
                              className="text-center font-sans font-extrabold uppercase tracking-[0.2em] text-rose-500/25"
                            >
                              <div className="text-4xl">TRIAL SAMPLE</div>
                              <div className="text-[10px] tracking-[0.24em]">UNPAID PREVIEW COPY</div>
                            </div>
                          ))}
                        </div>
                      )}
                      <pre className="relative z-10 whitespace-pre-wrap font-sans text-sm leading-relaxed text-white/90">
                        {previewDoc.content}
                      </pre>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[11px] text-[#A3A3A3]">
                        <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
                        {previewDoc.paymentStatus === 'confirmed'
                          ? 'Payment confirmed — clean final PDF is unlocked.'
                          : 'Watermark is permanently embedded in the downloadable trial PDF.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(null)}
                        className="rounded-xl border border-[#3A3A3A] px-4 py-2 text-xs font-semibold text-white"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Pay / Submit Proof Modal for AI Document */}
              {payingDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                  <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#D4AF37]/50 bg-[#121212] p-6 shadow-2xl">
                    <div className="flex items-start justify-between border-b border-[#2A2A2A] pb-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
                          Submit Payment Proof
                        </p>
                        <h3 className="mt-1 text-lg font-bold text-white">{payingDoc.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPayingDoc(null)}
                        className="text-white/50 hover:text-white"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleSubmitDocPayment(e)} className="mt-4 space-y-4 text-xs">
                      <div className="flex items-center justify-between rounded border border-[#D4AF37]/40 bg-[#1C1608] px-4 py-3">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#F5D76E]">
                          Amount Due
                        </span>
                        <span className="font-mono text-lg font-bold text-[#FACC15]">
                          {formatNgn(docPriceTotal(payingDoc, payApplyOpt))}
                        </span>
                      </div>

                      {(payingDoc.optionalFeeNgn ?? 0) > 0 && (
                        <label className="flex cursor-pointer items-center justify-between rounded border border-[#2A2A2A] bg-[#0A0A0A] p-3">
                          <span>{payingDoc.optionalFeeLabel || 'Optional Formatting Upgrade'}</span>
                          <span className="flex items-center gap-2">
                            <span className="font-mono text-[#F5D76E]">
                              +{formatNgn(payingDoc.optionalFeeNgn || 0)}
                            </span>
                            <input
                              type="checkbox"
                              checked={payApplyOpt}
                              onChange={(e) => setPayApplyOpt(e.target.checked)}
                            />
                          </span>
                        </label>
                      )}

                      <div>
                        <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                          Payment Method
                        </label>
                        <select
                          value={payMethodId}
                          onChange={(e) => setPayMethodId(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs text-white"
                        >
                          {activePaymentMethods.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.type.replace(/_/g, ' ')})
                            </option>
                          ))}
                        </select>
                      </div>

                      {(() => {
                        const sel = activePaymentMethods.find((m) => m.id === payMethodId) ?? activePaymentMethods[0];
                        if (!sel) return null;
                        return (
                          <div className="space-y-1 rounded border border-[#2A2A2A] bg-[#0A0A0A] p-3">
                            {sel.bankName && <p><span className="text-[#A3A3A3]">Bank:</span> <strong>{sel.bankName}</strong></p>}
                            {sel.accountName && <p><span className="text-[#A3A3A3]">Account Name:</span> <strong>{sel.accountName}</strong></p>}
                            {sel.accountNumber && (
                              <p>
                                <span className="text-[#A3A3A3]">Account No:</span>{' '}
                                <strong className="font-mono text-[#FACC15]">{sel.accountNumber}</strong>
                              </p>
                            )}
                            {sel.instructions && <p className="pt-1 text-[#A3A3A3]">{sel.instructions}</p>}
                          </div>
                        );
                      })()}

                      <div>
                        <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                          Transaction Reference / Confirmation ID *
                        </label>
                        <input
                          type="text"
                          required
                          value={payRef}
                          onChange={(e) => setPayRef(e.target.value)}
                          placeholder="e.g., GTB/NIP/20261220/00481"
                          className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#A3A3A3]">
                          Payment Note (Optional)
                        </label>
                        <input
                          type="text"
                          value={payNote}
                          onChange={(e) => setPayNote(e.target.value)}
                          placeholder="Sender name or details"
                          className="mt-1.5 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs text-white"
                        />
                      </div>

                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D4AF37]/50 bg-[#0A0A0A] px-3 py-3 text-[#F5D76E]">
                        <Upload className="h-4 w-4" />
                        <span>
                          {uploadingDocProof
                            ? 'Uploading...'
                            : payProofFile
                              ? `Attached: ${payProofFile.name}`
                              : 'Upload Payment Receipt / Screenshot'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadDocProof(f);
                          }}
                        />
                      </label>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setPayingDoc(null)}
                          className="rounded-xl border border-[#3A3A3A] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingDocPay}
                          className="rounded-xl bg-[#FACC15] px-5 py-2 text-xs font-bold text-[#0A0A0A] hover:bg-[#FDE047] disabled:opacity-50"
                        >
                          {submittingDocPay ? 'Submitting...' : 'Submit Payment Proof'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {editingDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                  <div className="w-full max-w-2xl rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 shadow-xl">
                    <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
                      <h3 className="text-lg font-bold text-white">Edit Trial Document (v{(editingDoc.version ?? 1) + 1})</h3>
                      <button
                        type="button"
                        onClick={() => setEditingDoc(null)}
                        className="text-white/50 hover:text-white"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={editDocTitle}
                      onChange={(e) => setEditDocTitle(e.target.value)}
                      className="mt-4 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-sm font-semibold text-white"
                    />
                    <textarea
                      rows={12}
                      value={editDocContent}
                      onChange={(e) => setEditDocContent(e.target.value)}
                      className="mt-3 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-xs leading-relaxed text-white"
                    />
                    <div className="mt-4 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingDoc(null)}
                        className="rounded-xl border border-[#2A2A2A] px-4 py-2 text-xs font-semibold text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveDocEdit()}
                        className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#0A0A0A]"
                      >
                        Save changes
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BOOKINGS */}
          {tab === 'bookings' && (
            <div className="space-y-4">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-white">{b.reference}</p>
                      <h3 className="mt-1 text-lg font-bold">
                        {b.details.departure} → {b.details.destination}
                      </h3>
                      <p className="text-xs text-white/60">
                        {b.details.tripType} · {b.details.departureDate}
                        {b.details.returnDate && b.details.returnDate !== 'N/A'
                          ? ` – ${b.details.returnDate}`
                          : ''}{' '}
                        · {b.details.passengers} · {b.details.travelClass}
                      </p>
                    </div>
                    <span className="rounded-xl bg-[#181818] px-3 py-1 text-xs font-semibold capitalize text-white">
                      {b.verifiedBookingRef ? `Verified PNR: ${b.verifiedBookingRef}` : 'Assisted Request (No ticket issued)'}
                    </span>
                  </div>

                  {b.travelQuote && b.travelQuote.options.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-[#2A2A2A] pt-4">
                      <p className="text-xs font-bold text-white">
                        Verified Supplier Fare Options (valid until {b.travelQuote.validUntil})
                      </p>
                      <div className="grid gap-3 md:grid-cols-2">
                        {b.travelQuote.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-[#3A3A3A] bg-[#181818] p-3.5 text-xs"
                          >
                            <div className="flex items-center justify-between font-bold text-white">
                              <span>{opt.airline}</span>
                              <span className="font-mono text-white">{formatNgn(opt.fareNgn)}</span>
                            </div>
                            <p className="mt-1 text-white/70">
                              {opt.route} · {opt.departureTime} – {opt.arrivalTime} ({opt.stops})
                            </p>
                            <p className="mt-0.5 text-white/55">Baggage: {opt.baggage}</p>
                          </div>
                        ))}
                      </div>
                      {b.travelQuote.supplierNote && (
                        <p className="text-xs text-white/60">{b.travelQuote.supplierNote}</p>
                      )}
                    </div>
                  )}

                  <a
                    href={buildWhatsAppUrl(
                      siteConfig.whatsappNumber,
`Hello ${siteConfig.companyName}, following up on flight request ${b.reference}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4ADE80] hover:underline"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Confirm option on WhatsApp
                  </a>
                </div>
              ))}
              {bookings.length === 0 && (
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                  No flight booking requests yet.
                </div>
              )}
            </div>
          )}

          {/* PAYMENTS */}
          {tab === 'payments' && (
            <div className="space-y-5">
              {activePaymentMethods.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {activePaymentMethods.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#D4AF37]/40 bg-[#181818] p-5 text-xs text-white"
                    >
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
                        {m.type.replace(/_/g, ' ')}
                      </p>
                      <p className="mt-1 text-sm font-bold text-white">{m.name}</p>
                      {(m.bankName || m.accountNumber) && (
                        <p className="mt-1.5 text-white/90">
                          <strong>{m.bankName}</strong> · {m.accountName} ·{' '}
                          <span className="font-mono font-bold text-[#FACC15]">{m.accountNumber}</span>
                        </p>
                      )}
                      {m.instructions && <p className="mt-1.5 text-white/75">{m.instructions}</p>}
                      {m.additionalInfo && <p className="mt-1 text-[11px] text-[#A3A3A3]">{m.additionalInfo}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                bank &&
                (bank.bankName || bank.accountNumber) && (
                  <div className="rounded-xl border border-[#3A3A3A] bg-[#181818] p-5 text-xs text-white">
                    <p className="font-bold">Official Bank Transfer Details</p>
                    <p className="mt-1">
                      <strong>{bank.bankName}</strong> · {bank.accountName} ·{' '}
                      <span className="font-mono font-bold">{bank.accountNumber}</span>
                    </p>
                    {bank.instructions && <p className="mt-1 text-white/80">{bank.instructions}</p>}
                  </div>
                )
              )}

              {invoices.map((inv) => {
                const canResubmit =
                  inv.status === 'pending' ||
                  inv.status === 'rejected' ||
                  inv.status === 'more_info_required';
                const statusBadge =
                  inv.status === 'paid'
                    ? 'border-emerald-500/40 bg-[#0A1F14] text-emerald-300'
                    : inv.status === 'awaiting_verification'
                      ? 'border-amber-400/50 bg-[#1C1608] text-[#FACC15]'
                      : inv.status === 'rejected'
                        ? 'border-rose-500/40 bg-[#220D10] text-rose-200'
                        : inv.status === 'more_info_required'
                          ? 'border-orange-400/40 bg-[#241509] text-orange-200'
                          : 'border-[#3A3A3A] bg-[#181818] text-[#D4D4D4]';

                return (
                <div
                  key={inv.id}
                  className="space-y-3 rounded-xl border border-[#2A2A2A] bg-[#121212] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-[#D4AF37]">{inv.reference}</p>
                      <h3 className="text-base font-bold text-white">{inv.serviceTitle}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/70">
                        <span className="font-mono font-semibold text-white">{formatNgn(inv.amountNgn)}</span>
                        <span className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase font-semibold ${statusBadge}`}>
                          {inv.status.replace(/_/g, ' ')}
                        </span>
                        {inv.paymentMethod && <span className="text-[#A3A3A3]">· {inv.paymentMethod}</span>}
                      </div>
                      {inv.verificationNote && (
                        <p className="mt-1.5 rounded border border-[#D4AF37]/30 bg-[#1C1608] px-3 py-1.5 text-xs text-[#F5D76E]">
                          Desk note: {inv.verificationNote}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {onlinePaymentsEnabled && inv.status !== 'paid' && inv.status !== 'refunded' && (
                        <button
                          type="button"
                          onClick={() => void handleOnlinePay(inv.id)}
                          className="rounded-xl bg-[#FACC15] px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] hover:bg-[#FDE047]"
                        >
                          Pay online
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void downloadReceiptPdf({
                            reference: inv.reference,
                            customerName: inv.customerName,
                            serviceTitle: inv.serviceTitle,
                            amountNgn: inv.amountNgn,
                            status: inv.status,
                            paymentMethod: inv.paymentMethod,
                            date: inv.updatedAt,
                            companyName: siteConfig.companyName,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-[#3A3A3A] px-3 py-2 text-xs font-semibold"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {inv.status === 'paid' ? 'Receipt PDF' : 'Proforma PDF'}
                      </button>
                    </div>
                  </div>

                  {canResubmit && (
                    <div className="grid gap-2 border-t border-[#2A2A2A] pt-3 sm:grid-cols-12">
                      <input
                        type="text"
                        placeholder="Transfer reference / receipt ID"
                        value={proofRef[inv.id] ?? ''}
                        onChange={(e) => setProofRef((p) => ({ ...p, [inv.id]: e.target.value }))}
                        className="rounded-xl border border-[#2A2A2A] px-3 py-2 text-xs sm:col-span-4"
                      />
                      <input
                        type="text"
                        placeholder="Optional sender note"
                        value={proofNote[inv.id] ?? ''}
                        onChange={(e) => setProofNote((p) => ({ ...p, [inv.id]: e.target.value }))}
                        className="rounded-xl border border-[#2A2A2A] px-3 py-2 text-xs sm:col-span-4"
                      />
                      <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-[#3A3A3A] bg-[#0A0A0A] px-2 py-2 text-[11px] font-medium sm:col-span-2">
                        <Upload className="h-3 w-3" />
                        <span className="truncate">
                          {uploadingProofFor === inv.id
                            ? 'Uploading...'
                            : proofFileIds[inv.id]?.name || 'Receipt'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadProofFile(inv.id, f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleSubmitProof(inv.id)}
                        className="rounded-xl bg-[#FACC15] px-3 py-2 text-xs font-semibold text-[#0A0A0A] hover:bg-[#FDE047] sm:col-span-2"
                      >
                        Submit proof
                      </button>
                    </div>
                  )}
                </div>
                );
              })}
              {invoices.length === 0 && (
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                  No invoices yet.
                </div>
              )}
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === 'notifications' && <NotificationOptIn />}
          {tab === 'notifications' && (
            <div className="space-y-3">
              {unreadCount > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="text-xs font-semibold text-white hover:underline"
                  >
                    Mark all as read
                  </button>
                </div>
              )}
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
                    n.read ? 'border-[#2A2A2A] bg-[#121212]' : 'border-[#3A3A3A] bg-[#181818]'
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold text-white">{n.title}</p>
                    <p className="mt-0.5 text-xs text-white/70">{n.message}</p>
                    <p className="mt-1 text-[10px] text-white/45">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNotificationRead(n.id)}
                        className="text-[11px] font-semibold text-white hover:underline"
                      >
                        Read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteNotification(n.id)}
                      aria-label="Delete notification"
                      className="text-white/40 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {notifications.length === 0 && (
                <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-12 text-center text-sm text-white/55">
                  You have no notifications.
                </div>
              )}
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Profile */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="text-base font-bold text-white">Profile Information</h2>
                <div className="mt-4 space-y-3">
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="Phone / WhatsApp"
                    className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ user: PublicUser }>('/api/auth/profile', {
                        method: 'PATCH',
                        body: JSON.stringify({ name: profileName, phone: profilePhone }),
                      });
                      onUserUpdate(res.user);
                      onNotify('Profile updated', 'success');
                    }}
                    className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                  >
                    Save profile
                  </button>
                </div>
              </div>

              {/* Password */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="text-base font-bold text-white">Change Password</h2>
                <div className="mt-4 space-y-3">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest('/api/auth/password', {
                          method: 'POST',
                          body: JSON.stringify({ currentPassword, newPassword }),
                        });
                        setCurrentPassword('');
                        setNewPassword('');
                        onNotify('Password updated', 'success');
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Failed', 'error');
                      }
                    }}
                    className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                  >
                    Update password
                  </button>
                </div>
              </div>

              {/* TOTP MFA */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-white" />
                  Two-Factor Authentication (TOTP)
                </h2>
                {!user.mfaEnabled ? (
                  <div className="mt-4 space-y-3 text-xs">
                    {!mfaSetup ? (
                      <>
                        <p className="text-white/65">
                          Protect your account with Google Authenticator, Authy, or 1Password.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest<{ secret: string; otpAuthUri: string }>(
                              '/api/auth/mfa/setup',
                              { method: 'POST' }
                            );
                            setMfaSetup(res);
                          }}
                          className="rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
                        >
                          Enable 2FA
                        </button>
                      </>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-white/70">
                          Add this setup key to your authenticator app:
                        </p>
                        <div className="rounded-xl bg-[#0A0A0A] p-3 font-mono text-xs break-all">
                          {mfaSetup.secret}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={mfaCode}
                            onChange={(e) => setMfaCode(e.target.value)}
                            placeholder="6-digit code"
                            className="flex-1 rounded-xl border border-[#2A2A2A] px-3 py-2 font-mono text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await apiRequest<{
                                  user: PublicUser;
                                  backupCodes: string[];
                                }>('/api/auth/mfa/verify-enable', {
                                  method: 'POST',
                                  body: JSON.stringify({ code: mfaCode }),
                                });
                                onUserUpdate(res.user);
                                setBackupCodes(res.backupCodes);
                                setMfaSetup(null);
                                setMfaCode('');
                                onNotify('Two-factor authentication enabled', 'success');
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : 'Invalid code', 'error');
                              }
                            }}
                            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                          >
                            Verify
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 text-xs">
                    <p className="font-semibold text-emerald-300">2FA is active on your account.</p>
                    {backupCodes.length > 0 && (
                      <div className="rounded-xl border border-[#D4AF37]/40 bg-[#1C1608] p-3">
                        <p className="font-bold text-[#F5D76E]">Save your one-time recovery codes:</p>
                        <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px]">
                          {backupCodes.map((c) => (
                            <span key={c}>{c}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="space-y-2 pt-2">
                      <input
                        type="password"
                        value={disableMfaPassword}
                        onChange={(e) => setDisableMfaPassword(e.target.value)}
                        placeholder="Current password"
                        className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={disableMfaCode}
                        onChange={(e) => setDisableMfaCode(e.target.value)}
                        placeholder="6-digit authenticator code"
                        className="w-full rounded-xl border border-[#2A2A2A] px-3 py-2 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await apiRequest<{ user: PublicUser }>(
                              '/api/auth/mfa/disable',
                              {
                                method: 'POST',
                                body: JSON.stringify({
                                  password: disableMfaPassword,
                                  code: disableMfaCode,
                                }),
                              }
                            );
                            onUserUpdate(res.user);
                            setDisableMfaPassword('');
                            setDisableMfaCode('');
                            onNotify('2FA disabled', 'info');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'Failed to disable 2FA', 'error');
                          }
                        }}
                        className="rounded-xl border border-rose-500/40 bg-[#220D10] px-3 py-2 text-xs font-semibold text-rose-200"
                      >
                        Disable 2FA
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Active Sessions */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6">
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-white">
                  <Monitor className="h-4 w-4 text-white" />
                  Active Sessions
                </h2>
                <ul className="mt-4 space-y-2 text-xs">
                  {sessions.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {s.current ? 'Current session' : 'Other device'}
                        </p>
                        <p className="truncate text-[10px] text-white/55">{s.userAgent}</p>
                      </div>
                      {!s.current && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSession(s.id)}
                          className="shrink-0 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Privacy & Data */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 lg:col-span-2">
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-white">
                  <KeyRound className="h-4 w-4 text-white" />
                  Privacy &amp; Data Controls
                </h2>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
                  <div>
                    <p className="text-xs text-white/65">
                      Download a machine-readable JSON copy of your profile, orders, documents, and invoices.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleExportMyData()}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#3A3A3A] px-4 py-2 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export my data (JSON)
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Confirm password to delete account"
                      className="rounded-xl border border-rose-500/40 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!deletePassword) {
                          onNotify('Enter your password to confirm deletion', 'error');
                          return;
                        }
                        try {
                          await apiRequest('/api/auth/delete-account', {
                            method: 'POST',
                            body: JSON.stringify({ password: deletePassword }),
                          });
                          onNotify('Account anonymized and signed out', 'info');
                          onLogout();
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'Deletion failed', 'error');
                        }
                      }}
                      className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Delete account
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
