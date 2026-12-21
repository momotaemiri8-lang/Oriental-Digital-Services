import { ArrowRight, Check, Info, MessageCircle, Plane, Search } from 'lucide-react';
import { useState } from 'react';
import { apiRequest, buildWhatsAppUrl, formatNgn } from '../../services/apiClient';
import type { AppRoute, PublicUser, ServiceItem, SiteConfig } from '../../types';

interface LiveOffer {
  id: string;
  owner: string;
  totalAmount: string;
  currency: string;
  slices: Array<{
    origin: string;
    destination: string;
    departAt: string;
    arriveAt: string;
    duration: string;
    stops: number;
  }>;
}

interface TravelDeskViewProps {
  services: ServiceItem[];
  siteConfig: SiteConfig;
  user: PublicUser | null;
  liveFlightsEnabled?: boolean;
  onNavigate: (route: AppRoute) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function TravelDeskView({
  services,
  siteConfig,
  user,
  liveFlightsEnabled = false,
  onNavigate,
  onNotify,
}: TravelDeskViewProps) {
  const flightService = services.find((s) => s.category === 'travel');

  const [tripType, setTripType] = useState<'one-way' | 'round-trip'>('round-trip');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [departDate, setDepartDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [adults, setAdults] = useState('1');
  const [children, setChildren] = useState('0');
  const [infants, setInfants] = useState('0');
  const [travelClass, setTravelClass] = useState('Economy');
  const [preferredAirline, setPreferredAirline] = useState('');
  const [baggage, setBaggage] = useState('1 checked bag (23kg)');
  const [flexibleDates, setFlexibleDates] = useState(false);
  const [notes, setNotes] = useState('');

  const [searchingLive, setSearchingLive] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [liveOffers, setLiveOffers] = useState<LiveOffer[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestRef, setRequestRef] = useState<string | null>(null);

  const handleLiveSearch = async () => {
    if (!from.trim() || !to.trim() || !departDate) {
      setError('Enter departure airport/code, destination airport/code, and departure date to search.');
      return;
    }
    setSearchingLive(true);
    setError(null);
    setLiveStatus(null);
    setLiveOffers([]);
    try {
      const originCode = from.match(/\b([A-Za-z]{3})\b/)?.[1]?.toUpperCase() || from.trim().slice(0, 3).toUpperCase();
      const destCode = to.match(/\b([A-Za-z]{3})\b/)?.[1]?.toUpperCase() || to.trim().slice(0, 3).toUpperCase();
      const res = await apiRequest<{
        mode: 'live' | 'assisted';
        message?: string;
        offers?: LiveOffer[];
      }>('/api/travel/search-offers', {
        method: 'POST',
        body: JSON.stringify({
          origin: originCode,
          destination: destCode,
          departureDate: departDate,
          returnDate: tripType === 'round-trip' ? returnDate || undefined : undefined,
          adults: Math.max(1, Number(adults) || 1),
          cabinClass: travelClass.toLowerCase().includes('business')
            ? 'business'
            : travelClass.toLowerCase().includes('premium')
              ? 'premium_economy'
              : travelClass.toLowerCase().includes('first')
                ? 'first'
                : 'economy',
        }),
      });
      if (res.mode === 'live' && res.offers?.length) {
        setLiveOffers(res.offers);
        onNotify(`Found ${res.offers.length} live supplier offer(s)`, 'success');
      } else {
        setLiveStatus(
          res.message ||
            'Assisted desk mode active — no live GDS results returned. Submit your request below for a human-verified quote.'
        );
      }
    } catch (err) {
      setLiveStatus(
        err instanceof Error
          ? err.message
          : 'Live flight search is currently unavailable. Please submit an assisted booking request.'
      );
    } finally {
      setSearchingLive(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!flightService) return;
    if (Math.max(0, Number(adults) || 0) < 1) {
      setError('At least one adult passenger (12+) is required.');
      return;
    }
    if (tripType === 'round-trip' && returnDate && departDate && returnDate < departDate) {
      setError('Return date cannot be earlier than departure date.');
      return;
    }
    if (!user) {
      onNotify('Sign in to submit your assisted flight booking request.', 'info');
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: { reference: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: flightService.id,
          details: {
            tripType,
            departure: from,
            destination: to,
            departureDate: departDate,
            returnDate: tripType === 'round-trip' ? returnDate : 'N/A',
            flexibleDates: flexibleDates ? 'Yes (±3 days)' : 'Exact dates',
            passengers: `${adults} adult(s), ${children} child(ren), ${infants} infant(s)`,
            travelClass,
            preferredAirline: preferredAirline || 'No preference',
            baggage,
            additionalPreferences: notes,
          },
        }),
      });
      setRequestRef(res.order.reference);
      onNotify(`Flight request ${res.order.reference} submitted`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit flight request.');
    } finally {
      setSubmitting(false);
    }
  };

  const waHref = buildWhatsAppUrl(
    siteConfig.whatsappNumber,
    `Hello ${siteConfig.companyName}, I would like assistance with a flight from ${from || '...'} to ${to || '...'}.`
  );

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 lg:px-12">
      <div className="max-w-3xl">
        <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#A3A3A3]">
          <Plane className="h-3.5 w-3.5 text-white" />
          Travel &amp; Flight Desk
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.4rem,4.5vw,3.9rem)] font-normal leading-[1.05] text-white">
          Assisted trackable <span className="italic">flight requests</span>.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#A3A3A3]">
          Submit your route, dates, passenger categories, cabin class, and baggage preferences for verified quoting and ticketing through authorized travel suppliers.
        </p>
      </div>

      {/* Honest integration status notice */}
      <div className="mt-7 flex items-start gap-3 border border-[#2A2A2A] bg-[#121212] px-5 py-4 text-xs leading-relaxed text-[#D4D4D4]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-white" />
        <span>
          <strong>{liveFlightsEnabled ? 'Live supplier search enabled:' : 'Assisted booking mode active:'}</strong>{' '}
          {siteConfig.integrations.flightGdsProvider}. This platform never generates fictional airline tickets, booking references, or boarding passes.
        </span>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="border border-[#2A2A2A] bg-[#121212] p-6 sm:p-8">
            {requestRef ? (
              <div className="py-12 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center border border-[#FACC15] bg-[#FACC15] text-[#0A0A0A]">
                  <Check className="h-5 w-5" />
                </div>
                <h2 className="mt-5 font-display text-3xl font-normal text-white">
                  Assisted request received
                </h2>
                <p className="mt-2 font-mono text-sm text-white">{requestRef}</p>
                <p className="mx-auto mt-3 max-w-md text-sm text-[#A3A3A3]">
                  Our travel desk will review real supplier availability for {from} → {to} and post verified options inside your dashboard. No ticket has been issued yet.
                </p>
                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="border border-[#FACC15] bg-[#FACC15] px-6 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#0A0A0A]"
                  >
                    View in Dashboard
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-[#16A34A] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Follow up on WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2A2A2A] pb-4">
                  <div className="flex w-fit items-center gap-6">
                    <button
                      type="button"
                      onClick={() => setTripType('round-trip')}
                      className={`border-b-2 pb-1.5 text-xs font-medium uppercase tracking-[0.1em] transition ${
                        tripType === 'round-trip'
                          ? 'border-[#D4AF37]/60 text-white'
                          : 'border-transparent text-[#A3A3A3]'
                      }`}
                    >
                      Round trip
                    </button>
                    <button
                      type="button"
                      onClick={() => setTripType('one-way')}
                      className={`border-b-2 pb-1.5 text-xs font-medium uppercase tracking-[0.1em] transition ${
                        tripType === 'one-way'
                          ? 'border-[#D4AF37]/60 text-white'
                          : 'border-transparent text-[#A3A3A3]'
                      }`}
                    >
                      One way
                    </button>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#D4D4D4]">
                    <input
                      type="checkbox"
                      checked={flexibleDates}
                      onChange={(e) => setFlexibleDates(e.target.checked)}
                      className="h-4 w-4 accent-[#FACC15]"
                    />
                    Flexible dates (±3 days)
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Departure airport / city</label>
                    <input
                      type="text"
                      required
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                      placeholder="Lagos (LOS)"
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Destination airport / city</label>
                    <input
                      type="text"
                      required
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      placeholder="London Heathrow (LHR)"
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Departure date</label>
                    <input
                      type="date"
                      required
                      value={departDate}
                      onChange={(e) => setDepartDate(e.target.value)}
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </div>
                  {tripType === 'round-trip' && (
                    <div>
                      <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Return date</label>
                      <input
                        type="date"
                        required
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Adults (12+)</label>
                    <input
                      type="number"
                      min="1"
                      max="9"
                      value={adults}
                      onChange={(e) => setAdults(e.target.value)}
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Children (2–11)</label>
                    <input
                      type="number"
                      min="0"
                      max="9"
                      value={children}
                      onChange={(e) => setChildren(e.target.value)}
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Infants (&lt;2)</label>
                    <input
                      type="number"
                      min="0"
                      max="4"
                      value={infants}
                      onChange={(e) => setInfants(e.target.value)}
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Travel class</label>
                    <select
                      value={travelClass}
                      onChange={(e) => setTravelClass(e.target.value)}
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                    >
                      <option>Economy</option>
                      <option>Premium Economy</option>
                      <option>Business</option>
                      <option>First Class</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Preferred airline</label>
                    <input
                      type="text"
                      value={preferredAirline}
                      onChange={(e) => setPreferredAirline(e.target.value)}
                      placeholder="Optional"
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Baggage requirement</label>
                    <input
                      type="text"
                      value={baggage}
                      onChange={(e) => setBaggage(e.target.value)}
                      className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] uppercase tracking-[0.1em] text-[#A3A3A3]">Multi-leg / additional preferences</label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Direct flights only, multi-city stops, meal or seat preferences..."
                    className="mt-1.5 w-full border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37]/60 focus:outline-none"
                  />
                </div>

                {error && <div className="border border-rose-500/40 bg-[#220D10] px-4 py-3 text-xs text-rose-200">{error}</div>}
                {liveStatus && (
                  <div className="border border-[#2A2A2A] bg-[#0A0A0A] px-4 py-3 text-xs text-[#D4D4D4]">
                    {liveStatus}
                  </div>
                )}

                {liveOffers.length > 0 && (
                  <div className="space-y-2 border border-[#2A2A2A] bg-[#0A0A0A] p-4">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#A3A3A3]">
                      Live supplier offers (indicative)
                    </p>
                    {liveOffers.slice(0, 5).map((offer) => (
                      <div
                        key={offer.id}
                        className="flex flex-wrap items-center justify-between gap-2 border border-[#2A2A2A] bg-[#121212] p-3 text-xs"
                      >
                        <div>
                          <p className="font-medium text-white">{offer.owner}</p>
                          <p className="text-[#A3A3A3]">
                            {offer.slices
                              .map((s) => `${s.origin} → ${s.destination} (${s.stops} stop)`)
                              .join(' · ')}
                          </p>
                        </div>
                        <span className="font-mono font-medium text-white">
                          {offer.currency} {offer.totalAmount}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    disabled={searchingLive}
                    onClick={() => void handleLiveSearch()}
                    className="inline-flex items-center justify-center gap-2 border border-[#3A3A3A] bg-[#121212] px-5 py-3 text-xs font-medium uppercase tracking-[0.12em] text-white transition hover:border-[#D4AF37]/60 disabled:opacity-45"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {searchingLive ? 'Checking suppliers...' : 'Check live fares'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex flex-1 items-center justify-center gap-2 border border-[#FACC15] bg-[#FACC15] px-6 py-3 text-sm font-semibold text-[#0A0A0A] rounded-full transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A] disabled:opacity-45"
                  >
                    {submitting
                      ? 'Submitting request...'
                      : `Submit assisted request${flightService ? ` · ${formatNgn(flightService.priceNgn)} desk fee` : ''}`}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <div className="bg-[#181818] p-7 text-white">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8A8A8A]">
              How ticketing works
            </p>
            <ol className="mt-5 space-y-3.5 text-xs leading-relaxed text-slate-300">
              <li>01. Submit your route, dates, passenger categories, and baggage preferences.</li>
              <li>02. Our desk checks live availability via authorized airline/GDS suppliers.</li>
              <li>03. Verified fare options and payment instructions appear inside your account.</li>
              <li>04. Only genuine confirmed bookings are issued and tracked.</li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
