import { LogOut, Search, Shield } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, formatNgn } from '../../services/apiClient';
import type { AppRoute, PublicUser, ServiceOrder } from '../../types';
import { OrderFulfillmentPanel } from './OrderFulfillmentPanel';

interface StaffDeskViewProps {
  user: PublicUser;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

type QueueFilter = 'all' | 'mine' | 'unassigned' | 'revisions' | 'travel';

export function StaffDeskView({ user, onNavigate, onLogout, onNotify }: StaffDeskViewProps) {
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ orders: ServiceOrder[] }>('/api/admin/orders');
      setOrders(res.orders);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load staff queue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const kpis = useMemo(
    () => ({
      total: orders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled').length,
      mine: orders.filter((o) => o.assignedStaffId === user.id && o.status !== 'completed').length,
      unassigned: orders.filter(
        (o) => !o.assignedStaffId && o.status !== 'completed' && o.status !== 'cancelled'
      ).length,
      revisions: orders.filter((o) => o.status === 'revision_requested').length,
    }),
    [orders, user.id]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'mine' && o.assignedStaffId !== user.id) return false;
      if (filter === 'unassigned' && o.assignedStaffId) return false;
      if (filter === 'revisions' && o.status !== 'revision_requested') return false;
      if (filter === 'travel' && o.category !== 'travel') return false;
      if (!q) return true;
      return `${o.reference} ${o.serviceTitle} ${o.customerName} ${o.customerEmail}`
        .toLowerCase()
        .includes(q);
    });
  }, [orders, filter, search, user.id]);

  const activeOrder = filtered.find((o) => o.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="min-h-[80vh] bg-[#0A0A0A] text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-6 border-b border-[#2A2A2A] pb-8">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
              Staff Operations Desk
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-white sm:text-5xl">
              Production &amp;{' '}
              <span className="font-bold text-[#F5D76E]">fulfillment queue</span>
            </h1>
            <p className="mt-2 text-xs text-[#A3A3A3]">
              Signed in as {user.name} · {user.department || 'Operations'} ({user.role})
            </p>
          </div>
          <div className="flex items-center gap-3">
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 border border-[#FACC15] bg-[#FACC15] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:bg-[#FDE047]"
              >
                <Shield className="h-3.5 w-3.5" />
                Super Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 border border-[#3A3A3A] bg-[#121212] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] text-white transition hover:border-rose-600 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </header>

        {/* Hairline KPI Strip */}
        <div className="grid grid-cols-2 border-b border-[#2A2A2A] lg:grid-cols-4">
          <div className="border-r border-b border-[#2A2A2A] py-6 pr-6 lg:border-b-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A3A3A3]">
              01 / Active Queue
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
              {kpis.total}
            </p>
          </div>
          <div className="border-b border-[#2A2A2A] py-6 pl-6 lg:border-r lg:border-b-0 lg:px-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A3A3A3]">
              02 / Assigned to Me
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
              {kpis.mine}
            </p>
          </div>
          <div className="border-r border-[#2A2A2A] py-6 pr-6 lg:px-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A3A3A3]">
              03 / Unassigned
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#F5D76E]">
              {kpis.unassigned}
            </p>
          </div>
          <div className="py-6 pl-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A3A3A3]">
              04 / Revisions Requested
            </p>
            <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-rose-200">
              {kpis.revisions}
            </p>
          </div>
        </div>

        {/* Underline Filter Bar + Search */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2A2A2A] py-5">
          <div className="flex flex-wrap gap-6" role="tablist" aria-label="Order queue filters">
            {(
              [
                ['all', 'All Orders'],
                ['mine', 'My Queue'],
                ['unassigned', 'Unassigned'],
                ['revisions', 'Revisions'],
                ['travel', 'Travel Desk'],
              ] as Array<[QueueFilter, string]>
            ).map(([k, label]) => {
              const active = filter === k;
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(k)}
                  className={`border-b-2 pb-2 text-xs uppercase tracking-[0.14em] transition ${
                    active
                      ? 'border-[#D4AF37] font-semibold text-white'
                      : 'border-transparent font-medium text-[#A3A3A3] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A3A3A3]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, service, client..."
              className="w-full border-0 border-b border-[#3A3A3A] bg-transparent py-2 pl-6 pr-2 text-xs text-white placeholder:text-[#8A8A8A] focus:border-[#D4AF37]/60 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="border-b border-[#2A2A2A] py-20 text-center text-xs uppercase tracking-[0.16em] text-[#A3A3A3]">
            Loading production queue...
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="divide-y divide-[#2A2A2A] border border-[#2A2A2A] bg-[#121212] lg:col-span-4 lg:self-start">
              {filtered.map((ord) => {
                const selected = ord.id === activeOrder?.id;
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => setSelectedId(ord.id)}
                    className={`w-full p-5 text-left transition ${
                      selected
                        ? 'bg-[#FACC15] text-[#0A0A0A]'
                        : 'bg-[#121212] text-white hover:bg-[#181818]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-medium tabular-nums ${
                          selected ? 'text-slate-200/80' : 'text-[#A3A3A3]'
                        }`}
                      >
                        {ord.reference}
                      </span>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                          selected ? 'text-slate-200/65' : 'text-[#A3A3A3]'
                        }`}
                      >
                        {ord.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p
                      className={`mt-2 text-sm font-medium ${
                        selected ? 'text-white' : 'text-white'
                      }`}
                    >
                      {ord.serviceTitle}
                    </p>
                    <p
                      className={`mt-1 text-xs ${
                        selected ? 'text-slate-200/70' : 'text-[#A3A3A3]'
                      }`}
                    >
                      {ord.customerName} ·{' '}
                      <span className="font-mono tabular-nums">{formatNgn(ord.amountNgn)}</span>
                    </p>
                    <p
                      className={`mt-2 font-mono text-[10px] uppercase tracking-[0.12em] ${
                        selected ? 'text-slate-200/50' : 'text-[#8A8A8A]'
                      }`}
                    >
                      {ord.assignedStaffName ? `Assigned: ${ord.assignedStaffName}` : 'Unassigned'}
                    </p>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="p-8 text-center text-xs text-[#A3A3A3]">
                  No orders match this queue filter.
                </div>
              )}
            </div>

            <div className="lg:col-span-8">
              {activeOrder ? (
                <OrderFulfillmentPanel
                  key={activeOrder.id}
                  order={activeOrder}
                  isAdmin={user.role === 'admin'}
                  onOrderUpdated={(updated) =>
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                  }
                  onNotify={onNotify}
                />
              ) : (
                <div className="border border-[#2A2A2A] bg-[#121212] p-14 text-center text-xs text-[#A3A3A3]">
                  Select an order from the queue to review details, attach deliverables, or add
                  internal notes.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
