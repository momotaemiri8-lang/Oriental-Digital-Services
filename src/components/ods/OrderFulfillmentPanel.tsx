import {
  Check,
  Download,
  Lock,
  MessageSquare,
  Plane,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import {
  apiRequest,
  downloadProtectedFile,
  formatNgn,
  uploadRealFile,
} from '../../services/apiClient';
import type { OrderStatus, PublicUser, ServiceOrder, TravelQuoteOption } from '../../types';

interface OrderFulfillmentPanelProps {
  order: ServiceOrder;
  isAdmin: boolean;
  staffList?: PublicUser[];
  onOrderUpdated: (updated: ServiceOrder) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const STATUS_OPTIONS: OrderStatus[] = [
  'submitted',
  'in_review',
  'in_progress',
  'revision_requested',
  'completed',
  'cancelled',
];

export function OrderFulfillmentPanel({
  order,
  isAdmin,
  staffList = [],
  onOrderUpdated,
  onNotify,
}: OrderFulfillmentPanelProps) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [deliverableSummary, setDeliverableSummary] = useState(order.deliverableSummary ?? '');
  const [replyText, setReplyText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [uploadingDeliv, setUploadingDeliv] = useState(false);

  // Travel quote builder state
  const [quoteOptions, setQuoteOptions] = useState<TravelQuoteOption[]>(
    order.travelQuote?.options?.length
      ? order.travelQuote.options
      : [
          {
            airline: '',
            route: `${order.details.departure || 'LOS'} → ${order.details.destination || ''}`,
            departureTime: '',
            arrivalTime: '',
            stops: 'Direct',
            baggage: order.details.baggage || '1 × 23kg',
            fareNgn: 0,
          },
        ]
  );
  const [quoteValidUntil, setQuoteValidUntil] = useState(order.travelQuote?.validUntil ?? '');
  const [quoteSupplierNote, setQuoteSupplierNote] = useState(order.travelQuote?.supplierNote ?? '');
  const [verifiedBookingRef, setVerifiedBookingRef] = useState(order.verifiedBookingRef ?? '');
  const [postingQuote, setPostingQuote] = useState(false);

  const handleSaveStatus = async (assignedStaffId?: string) => {
    setSavingStatus(true);
    try {
      const payload: Record<string, unknown> = { status, deliverableSummary };
      if (assignedStaffId !== undefined) payload.assignedStaffId = assignedStaffId;
      const res = await apiRequest<{ order: ServiceOrder }>(`/api/admin/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onOrderUpdated(res.order);
      onNotify(`Order ${order.reference} updated`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update order', 'error');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleClaim = async () => {
    try {
      const res = await apiRequest<{ order: ServiceOrder }>(`/api/staff/orders/${order.id}/claim`, {
        method: 'POST',
      });
      setStatus(res.order.status);
      onOrderUpdated(res.order);
      onNotify(`Claimed ${order.reference}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not claim order', 'error');
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim()) return;
    try {
      const res = await apiRequest<{ order: ServiceOrder }>(`/api/orders/${order.id}/message`, {
        method: 'POST',
        body: JSON.stringify({ text: replyText }),
      });
      onOrderUpdated(res.order);
      setReplyText('');
      onNotify('Reply sent to customer', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send reply', 'error');
    }
  };

  const handleAddInternalNote = async () => {
    if (!noteText.trim()) return;
    try {
      const res = await apiRequest<{ order: ServiceOrder }>(
        `/api/staff/orders/${order.id}/internal-note`,
        {
          method: 'POST',
          body: JSON.stringify({ text: noteText }),
        }
      );
      onOrderUpdated(res.order);
      setNoteText('');
      onNotify('Internal staff note added', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add note', 'error');
    }
  };

  const handleUploadDeliverable = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDeliv(true);
    try {
      const stored = await uploadRealFile(file, { kind: 'deliverable', orderId: order.id });
      const res = await apiRequest<{ order: ServiceOrder }>(
        `/api/staff/orders/${order.id}/deliverable`,
        {
          method: 'POST',
          body: JSON.stringify({ fileId: stored.id }),
        }
      );
      onOrderUpdated(res.order);
      onNotify(`Deliverable "${stored.name}" uploaded`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Deliverable upload failed', 'error');
    } finally {
      setUploadingDeliv(false);
      e.target.value = '';
    }
  };

  const handlePostTravelQuote = async () => {
    const cleanOptions = quoteOptions.filter(
      (o) => o.airline.trim() && o.route.trim() && o.fareNgn > 0
    );
    if (cleanOptions.length === 0 || !quoteValidUntil.trim()) {
      onNotify('Add at least one complete airline option and a quote expiry timestamp.', 'error');
      return;
    }
    setPostingQuote(true);
    try {
      const res = await apiRequest<{ order: ServiceOrder }>(
        `/api/staff/orders/${order.id}/travel-quote`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            options: cleanOptions,
            validUntil: quoteValidUntil,
            supplierNote: quoteSupplierNote || undefined,
            verifiedBookingRef: verifiedBookingRef || undefined,
          }),
        }
      );
      setStatus(res.order.status);
      onOrderUpdated(res.order);
      onNotify('Verified supplier quote posted to customer', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post quote', 'error');
    } finally {
      setPostingQuote(false);
    }
  };

  return (
    <div className="space-y-6 border border-[#2A2A2A] bg-[#121212] p-6 sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2A2A2A] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A3A3A3]">
            {order.reference}
          </p>
          <h3 className="mt-1.5 text-2xl font-light tracking-[-0.02em] text-white">
            {order.serviceTitle}
          </h3>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            {order.customerName} ({order.customerEmail}) ·{' '}
            <span className="font-mono tabular-nums text-white">
              {formatNgn(order.amountNgn)}
            </span>{' '}
            · <span className="capitalize">{order.category}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!order.assignedStaffId && (
            <button
              type="button"
              onClick={() => void handleClaim()}
              className="border border-[#FACC15] bg-[#FACC15] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:bg-[#FDE047]"
            >
              Claim order
            </button>
          )}
          {order.assignedStaffName && (
            <span className="border border-[#2A2A2A] bg-[#181818] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white">
              Assigned: {order.assignedStaffName}
            </span>
          )}
        </div>
      </div>

      {/* Status + Assignment + Deliverable Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#A3A3A3]">
            Order status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as OrderStatus)}
            className="mt-1.5 w-full border border-[#3A3A3A] bg-[#0A0A0A] px-3 py-2.5 text-xs font-medium capitalize text-white focus:border-[#D4AF37]/60 focus:outline-none"
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#A3A3A3]">
              Assign staff
            </label>
            <select
              value={order.assignedStaffId ?? ''}
              onChange={(e) => void handleSaveStatus(e.target.value)}
              className="mt-1.5 w-full border border-[#3A3A3A] bg-[#0A0A0A] px-3 py-2.5 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {staffList
                .filter((u) => u.active && (u.role === 'staff' || u.role === 'admin'))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.department || s.role})
                  </option>
                ))}
            </select>
          </div>
        )}

        <div className="flex items-end">
          <button
            type="button"
            disabled={savingStatus}
            onClick={() => void handleSaveStatus()}
            className="inline-flex w-full items-center justify-center gap-2 border border-[#FACC15] bg-[#FACC15] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:bg-[#FDE047] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {savingStatus ? 'Saving...' : 'Save status update'}
          </button>
        </div>
      </div>

      <div>
        <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#A3A3A3]">
          Deliverable summary (visible to customer)
        </label>
        <input
          type="text"
          value={deliverableSummary}
          onChange={(e) => setDeliverableSummary(e.target.value)}
          placeholder="e.g., Final print PDF & social PNG pack uploaded below."
          className="mt-1.5 w-full border border-[#3A3A3A] bg-[#0A0A0A] px-3 py-2.5 text-xs text-white placeholder:text-[#8A8A8A] focus:border-[#D4AF37]/60 focus:outline-none"
        />
      </div>

      {/* Submitted Intake Details */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="border border-[#2A2A2A] bg-[#0A0A0A] p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A3A3A3]">
            Customer Brief Details
          </p>
          <dl className="mt-3 space-y-2 text-xs">
            {Object.entries(order.details).map(([k, v]) => (
              <div key={k} className="flex flex-col border-b border-[#2A2A2A] pb-1.5 last:border-b-0 sm:flex-row sm:gap-3">
                <dt className="font-medium text-white sm:w-36 sm:shrink-0">{k}</dt>
                <dd className="break-words text-[#A3A3A3]">{v || '—'}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Attachments & Deliverables */}
        <div className="border border-[#2A2A2A] bg-[#0A0A0A] p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A3A3A3]">
              Files &amp; Deliverables ({order.attachments.length})
            </p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#FACC15] bg-[#FACC15] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047]">
              <Upload className="h-3 w-3" />
              {uploadingDeliv ? 'Uploading...' : 'Upload deliverable'}
              <input
                type="file"
                disabled={uploadingDeliv}
                className="hidden"
                onChange={(e) => void handleUploadDeliverable(e)}
              />
            </label>
          </div>
          <ul className="mt-4 space-y-2 text-xs">
            {order.attachments.map((att) => (
              <li
                key={att.id}
                className="flex items-center justify-between gap-3 border border-[#2A2A2A] bg-[#121212] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-white">{att.name}</p>
                  <p className="font-mono text-[10px] text-[#A3A3A3]">
                    {att.kind === 'deliverable' ? 'Deliverable' : 'Customer upload'} ·{' '}
                    {Math.round((att.sizeBytes || 0) / 1024)} KB
                  </p>
                </div>
                {att.fileId ? (
                  <button
                    type="button"
                    onClick={() =>
                      void downloadProtectedFile(att.fileId!, att.name).catch((e) =>
                        onNotify(e instanceof Error ? e.message : 'Download failed', 'error')
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 border border-[#3A3A3A] px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-white transition hover:border-[#D4AF37]/60 hover:bg-[#181818]"
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-[#A3A3A3]">Metadata only</span>
                )}
              </li>
            ))}
            {order.attachments.length === 0 && (
              <li className="text-[#A3A3A3]">No files attached yet.</li>
            )}
          </ul>
        </div>
      </div>

      {/* AI Structured Brief if present */}
      {order.aiOutput && (
        <details className="border border-[#2A2A2A] bg-[#181818] p-4 text-xs">
          <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.12em] text-white">
            View attached AI creative / editing plan
          </summary>
          <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap border border-[#2A2A2A] bg-[#121212] p-4 font-mono text-[11px] text-white/85">
            {order.aiOutput}
          </pre>
        </details>
      )}

      {/* Structured Travel Quote Builder */}
      {order.category === 'travel' && (
        <div className="space-y-4 border border-[#3A3A3A] bg-[#0A0A0A] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white">
              <Plane className="h-4 w-4" />
              Verified Supplier Flight Quote Builder
            </p>
            <button
              type="button"
              onClick={() =>
                setQuoteOptions((prev) => [
                  ...prev,
                  {
                    airline: '',
                    route: `${order.details.departure || ''} → ${order.details.destination || ''}`,
                    departureTime: '',
                    arrivalTime: '',
                    stops: 'Direct',
                    baggage: '1 × 23kg',
                    fareNgn: 0,
                  },
                ])
              }
              className="inline-flex items-center gap-1 border border-[#3A3A3A] bg-[#121212] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-white transition hover:border-[#D4AF37]/60"
            >
              <Plus className="h-3 w-3" />
              Add option
            </button>
          </div>

          <div className="space-y-3">
            {quoteOptions.map((opt, idx) => (
              <div
                key={idx}
                className="grid gap-2 border border-[#2A2A2A] bg-[#121212] p-3 sm:grid-cols-6"
              >
                <input
                  type="text"
                  placeholder="Airline"
                  value={opt.airline}
                  onChange={(e) =>
                    setQuoteOptions((p) =>
                      p.map((x, i) => (i === idx ? { ...x, airline: e.target.value } : x))
                    )
                  }
                  className="border border-[#3A3A3A] px-2.5 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Route (LOS → LHR)"
                  value={opt.route}
                  onChange={(e) =>
                    setQuoteOptions((p) =>
                      p.map((x, i) => (i === idx ? { ...x, route: e.target.value } : x))
                    )
                  }
                  className="border border-[#3A3A3A] px-2.5 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Depart (e.g. 22:15)"
                  value={opt.departureTime}
                  onChange={(e) =>
                    setQuoteOptions((p) =>
                      p.map((x, i) => (i === idx ? { ...x, departureTime: e.target.value } : x))
                    )
                  }
                  className="border border-[#3A3A3A] px-2.5 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Arrive (e.g. 05:10)"
                  value={opt.arrivalTime}
                  onChange={(e) =>
                    setQuoteOptions((p) =>
                      p.map((x, i) => (i === idx ? { ...x, arrivalTime: e.target.value } : x))
                    )
                  }
                  className="border border-[#3A3A3A] px-2.5 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Fare (NGN)"
                  value={opt.fareNgn || ''}
                  onChange={(e) =>
                    setQuoteOptions((p) =>
                      p.map((x, i) =>
                        i === idx ? { ...x, fareNgn: Number(e.target.value) || 0 } : x
                      )
                    )
                  }
                  className="border border-[#3A3A3A] px-2.5 py-2 font-mono text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Stops / Bag"
                    value={opt.stops}
                    onChange={(e) =>
                      setQuoteOptions((p) =>
                        p.map((x, i) => (i === idx ? { ...x, stops: e.target.value } : x))
                      )
                    }
                    className="min-w-0 flex-1 border border-[#3A3A3A] px-2.5 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
                  />
                  {quoteOptions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuoteOptions((p) => p.filter((_, i) => i !== idx))}
                      className="text-[#A3A3A3] transition hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Quote valid until (e.g. 24h from now)"
              value={quoteValidUntil}
              onChange={(e) => setQuoteValidUntil(e.target.value)}
              className="border border-[#3A3A3A] bg-[#121212] px-3 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Supplier note / conditions"
              value={quoteSupplierNote}
              onChange={(e) => setQuoteSupplierNote(e.target.value)}
              className="border border-[#3A3A3A] bg-[#121212] px-3 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Verified PNR (ONLY after supplier confirms)"
              value={verifiedBookingRef}
              onChange={(e) => setVerifiedBookingRef(e.target.value)}
              className="border border-[#3A3A3A] bg-[#121212] px-3 py-2 font-mono text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={postingQuote}
            onClick={() => void handlePostTravelQuote()}
            className="border border-[#FACC15] bg-[#FACC15] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:bg-[#FDE047] disabled:opacity-50"
          >
            {postingQuote ? 'Posting quote...' : 'Post verified quote to customer'}
          </button>
        </div>
      )}

      {/* Messages + Staff-only Internal Notes */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="border border-[#2A2A2A] p-5">
          <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white">
            <MessageSquare className="h-3.5 w-3.5" />
            Customer Conversation
          </p>
          <div className="mt-4 max-h-56 space-y-2.5 overflow-y-auto">
            {order.messages.map((m) => (
              <div
                key={m.id}
                className={`p-3 text-xs ${
                  m.senderRole === 'customer'
                    ? 'border border-[#2A2A2A] bg-[#0A0A0A] text-white'
                    : 'bg-[#FACC15] text-[#0A0A0A]'
                }`}
              >
                <p className="font-medium">
                  {m.senderName}{' '}
                  <span
                    className={`font-mono text-[10px] font-normal ${
                      m.senderRole === 'customer' ? 'text-[#A3A3A3]' : 'text-slate-200/60'
                    }`}
                  >
                    · {new Date(m.createdAt).toLocaleString()}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-wrap">{m.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write customer-visible reply..."
              className="min-w-0 flex-1 border border-[#3A3A3A] px-3 py-2 text-xs text-white focus:border-[#D4AF37]/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSendReply()}
              className="inline-flex shrink-0 items-center gap-1.5 border border-[#FACC15] bg-[#FACC15] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#FDE047]"
            >
              <Send className="h-3 w-3" />
              Send
            </button>
          </div>
        </div>

        <div className="border border-[#D4AF37]/40 bg-[#1C1608] p-5">
          <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#F5D76E]">
            <Lock className="h-3.5 w-3.5 text-[#F5D76E]" />
            Internal Staff Notes (Never shown to customers)
          </p>
          <div className="mt-4 max-h-56 space-y-2.5 overflow-y-auto">
            {(order.internalNotes ?? []).map((n) => (
              <div key={n.id} className="border border-[#D4AF37]/40 bg-[#121212] p-3 text-xs">
                <p className="font-medium text-[#F5D76E]">
                  {n.authorName}{' '}
                  <span className="font-mono text-[10px] font-normal text-[#F5D76E]/65">
                    · {new Date(n.createdAt).toLocaleString()}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-wrap text-white/85">{n.text}</p>
              </div>
            ))}
            {(order.internalNotes ?? []).length === 0 && (
              <p className="text-xs text-[#F5D76E]/70">No internal notes recorded yet.</p>
            )}
          </div>
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add private handoff or production note..."
              className="min-w-0 flex-1 border border-[#D4AF37]/40 bg-[#121212] px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleAddInternalNote()}
              className="shrink-0 bg-amber-800 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-white transition hover:bg-amber-900"
            >
              Add note
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
