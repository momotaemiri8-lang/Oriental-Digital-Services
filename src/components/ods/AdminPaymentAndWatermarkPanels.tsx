import {
  AlertTriangle,
  Check,
  CreditCard,
  Download,
  Edit3,
  FileCheck,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  apiRequest,
  downloadProtectedDocumentPdf,
  downloadProtectedFile,
  formatNgn,
  getAuthToken,
} from '../../services/apiClient';
import type {
  DocumentTemplate,
  InvoiceRecord,
  PaymentMethodConfig,
  PaymentMethodType,
  WatermarkConfig,
} from '../../types';

interface EnrichedPaymentRow {
  invoice: InvoiceRecord;
  customer: { id: string; name: string; email: string; phone: string };
  document: {
    id: string;
    title: string;
    category: string;
    paymentStatus?: string;
    finalStatus?: string;
    trialPdfFileId?: string;
    cleanPdfFileId?: string;
    cleanGeneratedAt?: string;
  } | null;
  proofFile: {
    id: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
  } | null;
}

const DEFAULT_WM: WatermarkConfig = {
  wording: 'TRIAL SAMPLE',
  supportingText: 'UNPAID PREVIEW COPY',
  fontFamily: 'helvetica',
  fontSize: 52,
  fontWeight: 'bold',
  color: '#B91C1C',
  opacity: 0.28,
  rotationAngle: 40,
  horizontalOffset: 0,
  verticalOffset: 0,
  repeatCount: 3,
  coverage: 'tiled',
};

// =========================================================
// 1. PAYMENT VERIFICATION CENTRE
// =========================================================
export function AdminPaymentVerificationPanel({
  onChanged,
  onNotify,
}: {
  onChanged: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [rows, setRows] = useState<EnrichedPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ payments: EnrichedPaymentRow[] }>(
        '/api/admin/document-payments'
      );
      setRows(res.payments);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load payment queue', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (
    invId: string,
    status: 'paid' | 'rejected' | 'more_info_required',
    fallbackNote: string
  ) => {
    setBusyId(invId);
    try {
      const res = await apiRequest<{
        invoice: InvoiceRecord;
        cleanFileId?: string;
        alreadyConfirmed?: boolean;
      }>(`/api/admin/invoices/${invId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          verificationNote: notes[invId] ?? fallbackNote,
        }),
      });
      if (status === 'paid') {
        onNotify(
          res.alreadyConfirmed
            ? 'Payment was already confirmed (duplicate prevented).'
            : res.cleanFileId
              ? 'Payment confirmed & Clean Final PDF generated automatically!'
              : 'Payment confirmed.',
          'success'
        );
      } else {
        onNotify(
          status === 'rejected'
            ? 'Payment marked Rejected and customer notified.'
            : 'Requested more information from customer.',
          'info'
        );
      }
      await load();
      onChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = rows.filter((r) => {
    if (filter === 'all') return true;
    return r.invoice.status === filter;
  });

  const pendingCount = rows.filter((r) => r.invoice.status === 'awaiting_verification').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#121212] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-[#F5D76E]">Payment Verification Queue</h3>
          {pendingCount > 0 && (
            <span className="rounded bg-[#FACC15] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0A0A0A]">
              {pendingCount} Awaiting Review
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-1.5 text-xs text-white"
          >
            <option value="all">All ({rows.length})</option>
            <option value="awaiting_verification">Awaiting Verification ({pendingCount})</option>
            <option value="paid">Confirmed / Paid</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
            <option value="more_info_required">More Info Required</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#2A2A2A] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#D4AF37]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-10 text-center text-xs text-[#A3A3A3]">
          Loading payment submissions...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-10 text-center text-xs text-[#A3A3A3]">
          No payment submissions match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ invoice: inv, customer, document: doc, proofFile }) => {
            const isPaid = inv.status === 'paid';
            const statusCls = isPaid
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
                className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-5 text-xs transition hover:border-[#D4AF37]/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#D4AF37]">{inv.reference}</span>
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusCls}`}
                      >
                        {inv.status.replace(/_/g, ' ')}
                      </span>
                      {doc && (
                        <span className="rounded border border-[#2A2A2A] bg-[#0A0A0A] px-2 py-0.5 font-mono text-[10px] text-[#F5D76E]">
                          AI Document
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-white">{inv.serviceTitle}</p>
                    <p className="text-white/75">
                      <strong>Customer:</strong> {customer.name}{' '}
                      {customer.email ? `· ${customer.email}` : ''}{' '}
                      {customer.phone ? `· ${customer.phone}` : ''}
                    </p>
                    <p className="text-white/70">
                      <strong>Expected:</strong>{' '}
                      <span className="font-mono font-bold text-[#FACC15]">
                        {formatNgn(inv.amountNgn)}
                      </span>{' '}
                      · <strong>Method:</strong> {inv.paymentMethod || '—'} ·{' '}
                      <strong>Tx Ref:</strong>{' '}
                      <span className="font-mono text-white">{inv.proofReference || '—'}</span>
                    </p>
                    {inv.paymentNote && (
                      <p className="text-[#A3A3A3]">
                        <strong>Customer note:</strong> {inv.paymentNote}
                      </p>
                    )}
                    <p className="text-[11px] text-[#737373]">
                      Submitted: {new Date(inv.updatedAt || inv.createdAt).toLocaleString()}
                      {inv.verifiedByName ? ` · Verified by ${inv.verifiedByName}` : ''}
                    </p>
                  </div>

                  {/* Evidence & PDF Downloads */}
                  <div className="flex flex-wrap gap-2">
                    {proofFile && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadProtectedFile(proofFile.id, proofFile.name).catch((e) =>
                            onNotify(e instanceof Error ? e.message : 'Download failed', 'error')
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#1C1608] px-3 py-1.5 font-semibold text-[#F5D76E] hover:bg-[#261E0B]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Proof: {proofFile.name.slice(0, 20)}
                      </button>
                    )}
                    {doc && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadProtectedDocumentPdf(
                            doc.id,
                            'trial',
                            `${doc.id}-TRIAL-SAMPLE.pdf`
                          ).catch((e) =>
                            onNotify(e instanceof Error ? e.message : 'Download failed', 'error')
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-[#220D10] px-2.5 py-1.5 text-[11px] font-semibold text-rose-200"
                      >
                        Trial PDF
                      </button>
                    )}
                    {doc?.cleanPdfFileId && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadProtectedDocumentPdf(
                            doc.id,
                            'clean',
                            `${doc.id}-CLEAN-FINAL.pdf`
                          ).catch((e) =>
                            onNotify(e instanceof Error ? e.message : 'Download failed', 'error')
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-[#0A1F14] px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300"
                      >
                        <FileCheck className="h-3.5 w-3.5" />
                        Clean PDF Ready
                      </button>
                    )}
                  </div>
                </div>

                {/* Admin Decision Controls */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#222] pt-3">
                  <input
                    type="text"
                    placeholder="Admin verification note (shown to customer)..."
                    value={notes[inv.id] ?? inv.verificationNote ?? ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [inv.id]: e.target.value }))}
                    className="min-w-[220px] flex-1 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                  {!isPaid && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === inv.id}
                        onClick={() =>
                          void handleAction(
                            inv.id,
                            'paid',
                            'Payment verified manually by administrator.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 font-bold text-[#0A0A0A] hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {doc ? 'Confirm & Generate Clean PDF' : 'Confirm Payment'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === inv.id}
                        onClick={() =>
                          void handleAction(
                            inv.id,
                            'more_info_required',
                            'Please upload a clearer receipt showing reference number and amount.'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-orange-400/50 bg-[#241509] px-3 py-1.5 font-semibold text-orange-200 hover:bg-[#331D0C] disabled:opacity-50"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        More Info
                      </button>
                      <button
                        type="button"
                        disabled={busyId === inv.id}
                        onClick={() =>
                          void handleAction(
                            inv.id,
                            'rejected',
                            'Payment could not be verified. Please verify details and resubmit.'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/50 bg-[#220D10] px-3 py-1.5 font-semibold text-rose-200 hover:bg-[#331419] disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// =========================================================
// 2. PAYMENT METHODS MANAGER
// =========================================================
export function AdminPaymentMethodsPanel({
  onRefreshBootstrap,
  onNotify,
}: {
  onRefreshBootstrap: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [methods, setMethods] = useState<PaymentMethodConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<PaymentMethodConfig> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ paymentMethods: PaymentMethodConfig[] }>(
        '/api/admin/payment-methods'
      );
      setMethods(res.paymentMethods);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load payment methods', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name?.trim()) {
      onNotify('Payment method name is required.', 'error');
      return;
    }
    try {
      if (editing.id) {
        await apiRequest(`/api/admin/payment-methods/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(editing),
        });
        onNotify('Payment method updated', 'success');
      } else {
        await apiRequest('/api/admin/payment-methods', {
          method: 'POST',
          body: JSON.stringify(editing),
        });
        onNotify('Payment method added', 'success');
      }
      setEditing(null);
      await load();
      await onRefreshBootstrap();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleToggle = async (m: PaymentMethodConfig) => {
    try {
      await apiRequest(`/api/admin/payment-methods/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !m.active }),
      });
      await load();
      await onRefreshBootstrap();
      onNotify(`${m.name} ${m.active ? 'deactivated' : 'activated'}`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDelete = async (m: PaymentMethodConfig) => {
    try {
      await apiRequest(`/api/admin/payment-methods/${m.id}`, { method: 'DELETE' });
      await load();
      await onRefreshBootstrap();
      onNotify(`${m.name} removed`, 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#121212] p-4">
        <div>
          <h3 className="text-sm font-bold text-[#F5D76E]">Configured Payment Methods</h3>
          <p className="text-xs text-[#A3A3A3]">
            Customers only see active methods below when submitting payment for clean documents. Gateway secrets are managed strictly via server environment variables.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              type: 'bank_transfer',
              active: true,
              requiresProof: true,
              bankName: '',
              accountName: '',
              accountNumber: '',
              instructions: '',
              additionalInfo: '',
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#0A0A0A] hover:bg-[#FDE047]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Payment Method
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-8 text-center text-xs text-[#A3A3A3]">
          Loading payment methods...
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {methods.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl border p-5 text-xs ${
                m.active
                  ? 'border-[#D4AF37]/40 bg-[#121212]'
                  : 'border-[#2A2A2A] bg-[#0A0A0A] opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
                    {m.type.replace(/_/g, ' ')}
                  </span>
                  <h4 className="mt-0.5 text-sm font-bold text-white">{m.name}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggle(m)}
                  className={`rounded px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                    m.active
                      ? 'border border-emerald-500/40 bg-[#0A1F14] text-emerald-300'
                      : 'border border-[#3A3A3A] bg-[#181818] text-[#A3A3A3]'
                  }`}
                >
                  {m.active ? 'Active' : 'Inactive'}
                </button>
              </div>
              {m.bankName && <p className="mt-2 text-white/85"><strong>Bank:</strong> {m.bankName}</p>}
              {m.accountName && <p className="text-white/85"><strong>Account Name:</strong> {m.accountName}</p>}
              {m.accountNumber && (
                <p className="text-white/85">
                  <strong>Account No:</strong>{' '}
                  <span className="font-mono font-bold text-[#FACC15]">{m.accountNumber}</span>
                </p>
              )}
              {m.instructions && <p className="mt-2 text-[#A3A3A3]">{m.instructions}</p>}
              <div className="mt-4 flex items-center gap-2 border-t border-[#222] pt-3">
                <button
                  type="button"
                  onClick={() => setEditing(m)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#2A2A2A] px-3 py-1.5 font-semibold text-white hover:border-[#D4AF37]"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(m)}
                  className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-semibold text-rose-400 hover:bg-[#220D10]"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#D4AF37]/50 bg-[#121212] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
              <h4 className="text-base font-bold text-white">
                {editing.id ? 'Edit Payment Method' : 'Add Payment Method'}
              </h4>
              <button type="button" onClick={() => setEditing(null)} className="text-[#A3A3A3] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">Display Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g., Bank Transfer (Zenith Bank)"
                  className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">Method Type</label>
                  <select
                    value={editing.type || 'bank_transfer'}
                    onChange={(e) => setEditing({ ...editing, type: e.target.value as PaymentMethodType })}
                    className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="bank_deposit">Bank Deposit</option>
                    <option value="payment_gateway">Payment Gateway</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-1.5">
                  <label className="flex items-center gap-2 text-white">
                    <input
                      type="checkbox"
                      checked={editing.active !== false}
                      onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                    />
                    Active for customers
                  </label>
                  <label className="flex items-center gap-2 text-white">
                    <input
                      type="checkbox"
                      checked={editing.requiresProof !== false}
                      onChange={(e) => setEditing({ ...editing, requiresProof: e.target.checked })}
                    />
                    Require tx reference
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Bank Name"
                  value={editing.bankName || ''}
                  onChange={(e) => setEditing({ ...editing, bankName: e.target.value })}
                  className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
                />
                <input
                  type="text"
                  placeholder="Account Number"
                  value={editing.accountNumber || ''}
                  onChange={(e) => setEditing({ ...editing, accountNumber: e.target.value })}
                  className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 font-mono text-white"
                />
              </div>
              <input
                type="text"
                placeholder="Account Name"
                value={editing.accountName || ''}
                onChange={(e) => setEditing({ ...editing, accountName: e.target.value })}
                className="w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
              />
              <textarea
                rows={3}
                placeholder="Customer instructions (shown before payment submission)..."
                value={editing.instructions || ''}
                onChange={(e) => setEditing({ ...editing, instructions: e.target.value })}
                className="w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
              />
              <input
                type="text"
                placeholder="Additional info / gateway provider label (no secret keys)"
                value={editing.additionalInfo || ''}
                onChange={(e) => setEditing({ ...editing, additionalInfo: e.target.value })}
                className="w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-[#3A3A3A] px-4 py-2 font-semibold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#FACC15] px-5 py-2 font-bold text-[#0A0A0A] hover:bg-[#FDE047]"
                >
                  Save Method
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================
// 3. DOCUMENT CATEGORY PRICING & TRIAL ACCESS MANAGER
// =========================================================
export function AdminDocumentPricingPanel({
  templates,
  onTemplatesChange,
  onRefreshBootstrap,
  onNotify,
}: {
  templates: DocumentTemplate[];
  onTemplatesChange: (next: DocumentTemplate[]) => void;
  onRefreshBootstrap: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Partial<DocumentTemplate>>>({});

  const getVal = (t: DocumentTemplate) => ({
    priceNgn: drafts[t.id]?.priceNgn ?? t.priceNgn ?? 10000,
    discountPercent: drafts[t.id]?.discountPercent ?? t.discountPercent ?? 0,
    optionalFeeNgn: drafts[t.id]?.optionalFeeNgn ?? t.optionalFeeNgn ?? 0,
    optionalFeeLabel: drafts[t.id]?.optionalFeeLabel ?? t.optionalFeeLabel ?? '',
    trialEnabled: drafts[t.id]?.trialEnabled ?? (t.trialEnabled !== false),
    active: drafts[t.id]?.active ?? t.active,
  });

  const handleSave = async (t: DocumentTemplate) => {
    const val = getVal(t);
    setSavingId(t.id);
    try {
      const res = await apiRequest<{ template: DocumentTemplate }>(
        `/api/admin/templates/${t.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(val),
        }
      );
      onTemplatesChange(templates.map((x) => (x.id === t.id ? res.template : x)));
      setDrafts((p) => {
        const next = { ...p };
        delete next[t.id];
        return next;
      });
      await onRefreshBootstrap();
      onNotify(`Saved pricing & trial settings for "${t.title}"`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-4">
        <h3 className="text-sm font-bold text-[#F5D76E]">AI Document Pricing &amp; Trial Access Manager</h3>
        <p className="mt-0.5 text-xs text-[#A3A3A3]">
          Set individual prices, discounts, optional fees, active status, and toggle Free Trial access per document category. Existing customer documents keep their originally locked price.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#121212]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-[#2A2A2A] bg-[#0A0A0A] font-mono text-[10px] uppercase tracking-wider text-[#A3A3A3]">
            <tr>
              <th className="px-4 py-3">Document Category</th>
              <th className="px-3 py-3">Base Price (₦)</th>
              <th className="px-3 py-3">Discount (%)</th>
              <th className="px-3 py-3">Optional Fee (₦)</th>
              <th className="px-3 py-3">Final Preview</th>
              <th className="px-3 py-3">Free Trial</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-4 py-3 text-right">Save</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222]">
            {templates.map((t) => {
              const v = getVal(t);
              const eff = Math.round(
                Math.max(0, Number(v.priceNgn) || 0) *
                  (1 - Math.min(90, Math.max(0, Number(v.discountPercent) || 0)) / 100)
              );
              const dirty = Boolean(drafts[t.id]);
              return (
                <tr key={t.id} className="hover:bg-[#181818]">
                  <td className="px-4 py-3">
                    <p className="font-bold text-white">{t.title}</p>
                    <p className="text-[10px] text-[#D4AF37]">{t.category}</p>
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="number"
                      min={0}
                      value={v.priceNgn}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [t.id]: { ...v, priceNgn: Number(e.target.value) },
                        }))
                      }
                      className="w-24 rounded border border-[#2A2A2A] bg-[#0A0A0A] px-2 py-1 font-mono text-white"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={v.discountPercent}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [t.id]: { ...v, discountPercent: Number(e.target.value) },
                        }))
                      }
                      className="w-16 rounded border border-[#2A2A2A] bg-[#0A0A0A] px-2 py-1 font-mono text-white"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="number"
                      min={0}
                      value={v.optionalFeeNgn}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [t.id]: { ...v, optionalFeeNgn: Number(e.target.value) },
                        }))
                      }
                      className="w-24 rounded border border-[#2A2A2A] bg-[#0A0A0A] px-2 py-1 font-mono text-white"
                    />
                  </td>
                  <td className="px-3 py-3 font-mono font-bold text-[#F5D76E]">
                    {formatNgn(eff)}
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((p) => ({
                          ...p,
                          [t.id]: { ...v, trialEnabled: !v.trialEnabled },
                        }))
                      }
                      className={`rounded border px-2 py-1 font-mono text-[10px] font-bold uppercase ${
                        v.trialEnabled
                          ? 'border-emerald-500/40 bg-[#0A1F14] text-emerald-300'
                          : 'border-rose-500/40 bg-[#220D10] text-rose-200'
                      }`}
                    >
                      {v.trialEnabled ? 'Trial ON' : 'Trial OFF'}
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((p) => ({
                          ...p,
                          [t.id]: { ...v, active: !v.active },
                        }))
                      }
                      className={`rounded border px-2 py-1 font-mono text-[10px] font-bold uppercase ${
                        v.active
                          ? 'border-[#D4AF37]/40 bg-[#1C1608] text-[#F5D76E]'
                          : 'border-[#3A3A3A] bg-[#181818] text-[#A3A3A3]'
                      }`}
                    >
                      {v.active ? 'Active' : 'Hidden'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={savingId === t.id || !dirty}
                      onClick={() => void handleSave(t)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#FACC15] px-3 py-1.5 font-bold text-[#0A0A0A] hover:bg-[#FDE047] disabled:opacity-35"
                    >
                      <Save className="h-3 w-3" />
                      {savingId === t.id ? '...' : 'Save'}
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

// =========================================================
// 4. WATERMARK CONFIGURATION STUDIO
// =========================================================
export function AdminWatermarkConfigPanel({
  onRefreshBootstrap,
  onNotify,
}: {
  onRefreshBootstrap: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [cfg, setCfg] = useState<WatermarkConfig>(DEFAULT_WM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingPreview, setDownloadingPreview] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<{ watermarkConfig: WatermarkConfig }>(
          '/api/admin/watermark-config'
        );
        setCfg(res.watermarkConfig);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Could not load watermark config', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [onNotify]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ watermarkConfig: WatermarkConfig }>(
        '/api/admin/watermark-config',
        { method: 'PATCH', body: JSON.stringify(cfg) }
      );
      setCfg(res.watermarkConfig);
      await onRefreshBootstrap();
      onNotify('Watermark configuration saved! Applies immediately to all new trial PDFs.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSamplePdf = async () => {
    setDownloadingPreview(true);
    try {
      const token = getAuthToken();
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const res = await fetch('/api/admin/watermark-preview', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify(cfg),
      });
      if (!res.ok) throw new Error('Could not generate watermark preview PDF');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'watermark-live-preview.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Sample server-generated PDF downloaded.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Preview failed', 'error');
    } finally {
      setDownloadingPreview(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#2A2A2A] bg-[#121212] p-10 text-center text-xs text-[#A3A3A3]">
        Loading watermark settings...
      </div>
    );
  }

  const repeatRows = cfg.coverage === 'center' ? 1 : Math.max(2, Math.min(5, cfg.repeatCount));

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Controls */}
      <div className="space-y-4 rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 text-xs lg:col-span-6">
        <div className="flex items-center gap-2 border-b border-[#2A2A2A] pb-3">
          <ShieldCheck className="h-4 w-4 text-[#F5D76E]" />
          <h3 className="text-sm font-bold text-[#F5D76E]">Trial Watermark Appearance Studio</h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Main Watermark Text
            </label>
            <input
              type="text"
              value={cfg.wording}
              onChange={(e) => setCfg({ ...cfg, wording: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Supporting Label
            </label>
            <input
              type="text"
              value={cfg.supportingText}
              onChange={(e) => setCfg({ ...cfg, supportingText: e.target.value })}
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">Font</label>
            <select
              value={cfg.fontFamily}
              onChange={(e) =>
                setCfg({ ...cfg, fontFamily: e.target.value as WatermarkConfig['fontFamily'] })
              }
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
            >
              <option value="helvetica">Helvetica</option>
              <option value="times">Times</option>
              <option value="courier">Courier</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">Weight</label>
            <select
              value={cfg.fontWeight}
              onChange={(e) =>
                setCfg({ ...cfg, fontWeight: e.target.value as WatermarkConfig['fontWeight'] })
              }
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
            >
              <option value="bold">Bold</option>
              <option value="normal">Normal</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">Coverage</label>
            <select
              value={cfg.coverage}
              onChange={(e) =>
                setCfg({ ...cfg, coverage: e.target.value as WatermarkConfig['coverage'] })
              }
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-white"
            >
              <option value="tiled">Tiled (Full Page)</option>
              <option value="center">Single Center</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Color ({cfg.color})
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                value={cfg.color}
                onChange={(e) => setCfg({ ...cfg, color: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded border border-[#2A2A2A] bg-[#0A0A0A]"
              />
              <input
                type="text"
                value={cfg.color}
                onChange={(e) => setCfg({ ...cfg, color: e.target.value })}
                className="flex-1 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 font-mono text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Font Size: {cfg.fontSize}pt
            </label>
            <input
              type="range"
              min={20}
              max={84}
              value={cfg.fontSize}
              onChange={(e) => setCfg({ ...cfg, fontSize: Number(e.target.value) })}
              className="mt-3 w-full accent-[#FACC15]"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Opacity: {Math.round(cfg.opacity * 100)}%
            </label>
            <input
              type="range"
              min={0.08}
              max={0.85}
              step={0.02}
              value={cfg.opacity}
              onChange={(e) => setCfg({ ...cfg, opacity: Number(e.target.value) })}
              className="mt-2 w-full accent-[#FACC15]"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Rotation Angle: {cfg.rotationAngle}°
            </label>
            <input
              type="range"
              min={-65}
              max={65}
              value={cfg.rotationAngle}
              onChange={(e) => setCfg({ ...cfg, rotationAngle: Number(e.target.value) })}
              className="mt-2 w-full accent-[#FACC15]"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              Repeats: {cfg.repeatCount}
            </label>
            <input
              type="range"
              min={1}
              max={5}
              value={cfg.repeatCount}
              onChange={(e) => setCfg({ ...cfg, repeatCount: Number(e.target.value) })}
              className="mt-2 w-full accent-[#FACC15]"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              H-Offset (pt)
            </label>
            <input
              type="number"
              min={-160}
              max={160}
              value={cfg.horizontalOffset}
              onChange={(e) => setCfg({ ...cfg, horizontalOffset: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-2.5 py-1.5 font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#A3A3A3]">
              V-Offset (pt)
            </label>
            <input
              type="number"
              min={-240}
              max={240}
              value={cfg.verticalOffset}
              onChange={(e) => setCfg({ ...cfg, verticalOffset: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-2.5 py-1.5 font-mono text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[#2A2A2A] pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FACC15] px-5 py-2.5 font-bold text-[#0A0A0A] hover:bg-[#FDE047] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Watermark Settings'}
          </button>
          <button
            type="button"
            disabled={downloadingPreview}
            onClick={() => void handleDownloadSamplePdf()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#1C1608] px-4 py-2.5 font-semibold text-[#F5D76E] hover:bg-[#261E0B] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingPreview ? 'Generating...' : 'Download Sample Server PDF'}
          </button>
          <button
            type="button"
            onClick={() => setCfg(DEFAULT_WM)}
            className="rounded-xl border border-[#2A2A2A] px-3 py-2.5 font-semibold text-[#A3A3A3] hover:text-white"
          >
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Live Preview Sheet */}
      <div className="flex flex-col rounded-xl border border-[#2A2A2A] bg-[#121212] p-6 lg:col-span-6">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
            Live A4 Document Preview
          </p>
          <CreditCard className="h-3.5 w-3.5 text-[#A3A3A3]" />
        </div>
        <div className="relative flex-1 overflow-hidden rounded border border-[#3A3A3A] bg-white text-slate-900 shadow-lg min-h-[440px]">
          {/* Obsidian/Gold header */}
          <div className="flex items-center justify-between border-b-4 border-[#D4AF37] bg-[#0A0A0A] px-6 py-4 text-white">
            <div>
              <p className="text-xs font-bold text-[#FACC15]">ORIENTAL DIGITAL SERVICES</p>
              <p className="text-[9px] text-[#D4AF37]">www.orientalservices.com.ng</p>
            </div>
            <span className="rounded bg-red-700 px-2.5 py-1 text-[9px] font-bold uppercase text-white">
              {cfg.wording.slice(0, 18)}
            </span>
          </div>

          <div className="space-y-3 p-6 text-[11px] leading-relaxed text-slate-700">
            <p className="text-[9px] font-bold uppercase tracking-wider text-amber-700">
              BUSINESS DOCUMENTS
            </p>
            <h4 className="text-base font-bold text-slate-900">
              Memorandum of Understanding (Trial Preview)
            </h4>
            <p>
              This live preview mirrors how the embedded PDF watermark will sit diagonally across every page of unpaid trial documents.
            </p>
            <p>
              1. Scope of Agreement: The parties hereby agree to collaborate on digital design, branding, and document preparation services under the terms outlined herein.
            </p>
            <p>
              2. Payment Verification: Final unwatermarked PDFs are released automatically only after administrator verification inside the Payment Verification Centre.
            </p>
            <p>
              3. Embedded Protection: Because the watermark is written permanently into the server-side PDF stream, it remains intact across viewing, downloading, and printing.
            </p>
          </div>

          {/* Embedded preview layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-around overflow-hidden"
            style={{
              transform: `translate(${cfg.horizontalOffset * 0.4}px, ${cfg.verticalOffset * 0.4}px)`,
            }}
          >
            {Array.from({ length: repeatRows }).map((_, idx) => (
              <div
                key={idx}
                style={{
                  transform: `rotate(-${cfg.rotationAngle}deg)`,
                  color: cfg.color,
                  opacity: cfg.opacity,
                  fontFamily:
                    cfg.fontFamily === 'times'
                      ? 'Georgia, serif'
                      : cfg.fontFamily === 'courier'
                        ? 'monospace'
                        : 'sans-serif',
                  fontWeight: cfg.fontWeight === 'normal' ? 400 : 800,
                }}
                className="text-center uppercase tracking-[0.12em]"
              >
                <div style={{ fontSize: `${Math.round(cfg.fontSize * 0.62)}px`, lineHeight: 1 }}>
                  {cfg.wording || 'TRIAL SAMPLE'}
                </div>
                {cfg.supportingText && (
                  <div
                    style={{
                      fontSize: `${Math.max(8, Math.round(cfg.fontSize * 0.16))}px`,
                      letterSpacing: '0.2em',
                      marginTop: '3px',
                    }}
                  >
                    {cfg.supportingText}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Bottom warning bar */}
          <div className="absolute inset-x-0 bottom-0 bg-red-700 py-1.5 text-center text-[8px] font-bold uppercase tracking-wider text-white">
            {cfg.wording} | {cfg.supportingText || 'UNPAID PREVIEW COPY'} | PAY TO UNLOCK CLEAN COPY
          </div>
        </div>
      </div>
    </div>
  );
}
