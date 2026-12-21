interface BrandMarkProps {
  companyName: string;
  logoUrl?: string;
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md';
}

export function BrandMark({
  companyName,
  logoUrl,
  size = 'md',
}: BrandMarkProps) {
  const box = size === 'sm' ? 'h-7 w-7 text-[11px] rounded-lg' : 'h-8 w-8 text-xs rounded-lg';

  if (logoUrl && /^https?:\/\//i.test(logoUrl)) {
    return (
      <img
        src={logoUrl}
        alt={`${companyName} logo`}
        className={`${size === 'sm' ? 'h-7 w-7' : 'h-8 w-8'} rounded-lg object-contain`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`flex ${box} shrink-0 items-center justify-center border border-[#D4AF37]/60 bg-[#121212] font-display font-extrabold tracking-tight text-[#FACC15]`}
    >
      OD
    </span>
  );
}
