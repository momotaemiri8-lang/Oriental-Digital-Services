import type { CountryOption } from '../types';

interface CountryFlagProps {
  code: CountryOption['code'];
  className?: string;
}

export function CountryFlag({ code, className = 'w-6 h-4 rounded-[3px] shrink-0' }: CountryFlagProps) {
  switch (code) {
    case 'US':
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#B22234" />
          <path d="M0 2h24v1.5H0zm0 3.2h24v1.5H0zm0 3.2h24v1.5H0zm0 3.2h24v1.5H0z" fill="#fff" />
          <rect width="10.5" height="8.5" fill="#3C3B6E" />
          <g fill="#fff">
            <circle cx="2" cy="2" r="0.6" />
            <circle cx="5.2" cy="2" r="0.6" />
            <circle cx="8.4" cy="2" r="0.6" />
            <circle cx="3.6" cy="4.2" r="0.6" />
            <circle cx="6.8" cy="4.2" r="0.6" />
            <circle cx="2" cy="6.4" r="0.6" />
            <circle cx="5.2" cy="6.4" r="0.6" />
            <circle cx="8.4" cy="6.4" r="0.6" />
          </g>
        </svg>
      );
    case 'GB':
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0 0l24 16M24 0L0 16" stroke="#fff" strokeWidth="3" />
          <path d="M0 0l24 16M24 0L0 16" stroke="#C8102E" strokeWidth="1.5" />
          <path d="M12 0v16M0 8h24" stroke="#fff" strokeWidth="5" />
          <path d="M12 0v16M0 8h24" stroke="#C8102E" strokeWidth="3" />
        </svg>
      );
    case 'CA':
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#fff" />
          <rect width="6" height="16" fill="#D52B1E" />
          <rect x="18" width="6" height="16" fill="#D52B1E" />
          <path d="M12 3.2l.9 2.4 2.1-.6-.8 2 1.8 1.2-1.8.6.4 1.8-2-.5v2.7h-1.2v-2.7l-2 .5.4-1.8-1.8-.6 1.8-1.2-.8-2 2.1.6z" fill="#D52B1E" />
        </svg>
      );
    case 'NL':
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="5.34" fill="#AE1C28" />
          <rect y="5.33" width="24" height="5.34" fill="#fff" />
          <rect y="10.66" width="24" height="5.34" fill="#21468B" />
        </svg>
      );
    case 'FR':
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="8" height="16" fill="#002395" />
          <rect x="8" width="8" height="16" fill="#fff" />
          <rect x="16" width="8" height="16" fill="#ED2939" />
        </svg>
      );
    case 'DE':
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="5.34" fill="#000000" />
          <rect y="5.33" width="24" height="5.34" fill="#DD0000" />
          <rect y="10.66" width="24" height="5.34" fill="#FFCE00" />
        </svg>
      );
  }
}
