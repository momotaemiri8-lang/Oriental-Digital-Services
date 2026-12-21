export interface LiveFlightOffer {
  id: string;
  airline: string;
  route: string;
  departureTime: string;
  arrivalTime: string;
  stops: string;
  currency: string;
  totalFare: number;
}

export function isLiveFlightApiConfigured(): boolean {
  return Boolean(
    process.env.DUFFEL_API_KEY?.trim() ||
      (process.env.AMADEUS_CLIENT_ID?.trim() && process.env.AMADEUS_CLIENT_SECRET?.trim())
  );
}

export async function searchFlightOffers(params: {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  adults: number;
  cabinClass: string;
}): Promise<{ mode: 'live' | 'assisted'; offers: LiveFlightOffer[]; message: string }> {
  const duffelKey = process.env.DUFFEL_API_KEY?.trim();
  if (!duffelKey) {
    return {
      mode: 'assisted',
      offers: [],
      message:
        'Live airline/GDS credentials are not yet configured. Submit an assisted booking request and our travel desk will quote real supplier availability.',
    };
  }

  const slices: Array<{ origin: string; destination: string; departure_date: string }> = [
    {
      origin: params.origin.toUpperCase().slice(0, 3),
      destination: params.destination.toUpperCase().slice(0, 3),
      departure_date: params.departureDate,
    },
  ];
  if (params.returnDate) {
    slices.push({
      origin: params.destination.toUpperCase().slice(0, 3),
      destination: params.origin.toUpperCase().slice(0, 3),
      departure_date: params.returnDate,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch('https://api.duffel.com/air/offer_requests?return_offers=true', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${duffelKey}`,
        'Duffel-Version': 'v2',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          slices,
          passengers: Array.from({ length: Math.min(9, Math.max(1, params.adults)) }, () => ({
            type: 'adult',
          })),
          cabin_class: params.cabinClass.toLowerCase().includes('business')
            ? 'business'
            : params.cabinClass.toLowerCase().includes('first')
              ? 'first'
              : 'economy',
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        mode: 'assisted',
        offers: [],
        message: 'Could not reach the live airline supplier right now. Please submit an assisted request.',
      };
    }

    const json = (await res.json()) as {
      data?: {
        offers?: Array<{
          id: string;
          owner?: { name?: string };
          total_amount?: string;
          total_currency?: string;
          slices?: Array<{
            segments?: Array<{
              departing_at?: string;
              arriving_at?: string;
              origin?: { iata_code?: string };
              destination?: { iata_code?: string };
            }>;
          }>;
        }>;
      };
    };

    const offers: LiveFlightOffer[] = (json.data?.offers ?? []).slice(0, 8).map((o) => {
      const segs = o.slices?.[0]?.segments ?? [];
      const first = segs[0];
      const last = segs[segs.length - 1];
      return {
        id: o.id,
        airline: o.owner?.name || 'Authorized Carrier',
        route: `${first?.origin?.iata_code || params.origin} → ${last?.destination?.iata_code || params.destination}`,
        departureTime: first?.departing_at || params.departureDate,
        arrivalTime: last?.arriving_at || '',
        stops: segs.length > 1 ? `${segs.length - 1} stop(s)` : 'Non-stop',
        currency: o.total_currency || 'USD',
        totalFare: Number(o.total_amount || 0),
      };
    });

    return {
      mode: 'live',
      offers,
      message: offers.length
        ? 'Live authorized supplier offers retrieved.'
        : 'No matching live offers found. You can still submit an assisted request.',
    };
  } catch {
    return {
      mode: 'assisted',
      offers: [],
      message: 'Live airline search timed out. Please submit an assisted booking request.',
    };
  } finally {
    clearTimeout(timer);
  }
}
