import heroAgencyImg from './images/hero_agency_studio_1797686776525.jpg';
import luxDesignBrandingImg from './images/lux_design_branding_1797690957915.jpg';
import luxDocumentPrepImg from './images/lux_document_prep_1797690958581.jpg';
import luxHeroStudioImg from './images/lux_hero_studio_1797690957622.jpg';
import luxPhotoEditingImg from './images/lux_photo_editing_1797690960389.jpg';
import luxShippingCustomsImg from './images/lux_shipping_customs_1797690960746.jpg';
import luxTravelFlightsImg from './images/lux_travel_flights_1797690958939.jpg';
import obEditorialPosterImg from './images/ob_editorial_poster_1797689500529.jpg';
import obHeroStudioImg from './images/ob_hero_studio_1797689499315.jpg';
import obPortraitRetouchImg from './images/ob_portrait_retouch_1797689500023.jpg';
import obPrintStationeryImg from './images/ob_print_stationery_1797689499440.jpg';
import portfolioBrandImg from './images/portfolio_brand_identity_1797686776140.jpg';
import portfolioFlyerImg from './images/portfolio_event_flyer_1797686775864.jpg';
import showcaseDocTravelImg from './images/showcase_document_travel_1797686776194.jpg';
import showcasePhotoImg from './images/showcase_photo_editing_1797686775889.jpg';

/** Bundled fallbacks. The backend media library can replace any of these at runtime. */
export const MEDIA = {
  luxHeroStudio: luxHeroStudioImg,
  luxDesignBranding: luxDesignBrandingImg,
  luxPhotoEditing: luxPhotoEditingImg,
  luxDocumentPrep: luxDocumentPrepImg,
  luxShippingCustoms: luxShippingCustomsImg,
  luxTravelFlights: luxTravelFlightsImg,
  heroAgency: heroAgencyImg,
  obHeroStudio: obHeroStudioImg,
  obPrintStationery: obPrintStationeryImg,
  obEditorialPoster: obEditorialPosterImg,
  obPortraitRetouch: obPortraitRetouchImg,
  portfolioFlyer: portfolioFlyerImg,
  portfolioBrand: portfolioBrandImg,
  showcasePhoto: showcasePhotoImg,
  showcaseDocTravel: showcaseDocTravelImg,
} as const;

export type MediaKey = keyof typeof MEDIA;

export interface MediaMeta {
  alt: string;
  width: number;
  height: number;
}

/** Descriptive alt text and intrinsic size for each bundled image (used for layout stability). */
export const MEDIA_META: Record<MediaKey, MediaMeta> = {
  luxHeroStudio: { alt: 'Black and gold creative studio workspace', width: 1376, height: 768 },
  luxDesignBranding: { alt: 'Brand identity and design kit on a dark studio table', width: 1200, height: 896 },
  luxPhotoEditing: { alt: 'Portrait being retouched in a photo editing workstation', width: 1200, height: 896 },
  luxDocumentPrep: { alt: 'Structured business documents prepared for submission', width: 1200, height: 896 },
  luxShippingCustoms: { alt: 'Shipping and customs paperwork in organised folders', width: 1200, height: 896 },
  luxTravelFlights: { alt: 'Flight itinerary planning at a travel desk', width: 1200, height: 896 },
  heroAgency: { alt: 'Creative agency studio at work', width: 1376, height: 768 },
  obHeroStudio: { alt: 'Studio showcase of design and editing work', width: 1200, height: 896 },
  obPrintStationery: { alt: 'Printed stationery and business cards', width: 1200, height: 896 },
  obEditorialPoster: { alt: 'Editorial poster design', width: 896, height: 1200 },
  obPortraitRetouch: { alt: 'Portrait retouching example', width: 896, height: 1200 },
  portfolioFlyer: { alt: 'Event flyer design', width: 1200, height: 896 },
  portfolioBrand: { alt: 'Brand identity project', width: 1200, height: 896 },
  showcasePhoto: { alt: 'Photo editing showcase', width: 1200, height: 896 },
  showcaseDocTravel: { alt: 'Document and travel services showcase', width: 1200, height: 896 },
};

export interface LiveMediaEntry {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  custom: boolean;
}

// Replaced by App after bootstrap; empty until then, so bundled images show first.
let liveLibrary: Record<string, LiveMediaEntry> = {};

export function setMediaLibrary(lib: Record<string, LiveMediaEntry> | null | undefined): void {
  liveLibrary = lib ?? {};
}

function live(key: string): LiveMediaEntry | undefined {
  return Object.prototype.hasOwnProperty.call(liveLibrary, key) ? liveLibrary[key] : undefined;
}

/** URL for a bundled slot, honouring any backend replacement. */
export function mediaUrl(key: MediaKey): string {
  return live(key)?.url ?? MEDIA[key];
}

export function mediaMeta(key: string): { alt: string; width: number | null; height: number | null } {
  const base = Object.prototype.hasOwnProperty.call(MEDIA_META, key) ? MEDIA_META[key as MediaKey] : undefined;
  const entry = live(key);
  return {
    alt: entry?.alt || base?.alt || '',
    width: entry?.width ?? base?.width ?? null,
    height: entry?.height ?? base?.height ?? null,
  };
}

/** Resolve a CMS imageUrl: `media:<key>` (bundled or uploaded), an https/relative URL, or the fallback. */
export function resolveMediaUrl(url: string | undefined, fallback: string): string {
  if (!url || !url.trim()) return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith('media:')) {
    const key = trimmed.slice('media:'.length);
    const hit = live(key)?.url;
    if (hit) return hit;
    return Object.prototype.hasOwnProperty.call(MEDIA, key) ? MEDIA[key as MediaKey] : fallback;
  }
  if (/^(https?:\/\/|\/|data:image\/)/i.test(trimmed)) return trimmed;
  return fallback;
}
