import { useStore } from '../context/StoreContext';

interface BrandLogoProps {
  variant?: 'main' | 'compact' | 'mobile' | 'footer';
  className?: string;
  srcOverride?: string;
}

const BRAND_LOGO_SRC = '/assets/aistudio/Ehsan_Collection_Luxury_Fashion_Logo_e4381714.png';

export function BrandLogo({ variant = 'compact', className = '', srcOverride }: BrandLogoProps) {
  const { settings } = useStore();
  const logoSrc = srcOverride?.trim() || settings?.logoUrl?.trim() || BRAND_LOGO_SRC;

  if (variant === 'mobile') {
    return (
      <span className={`inline-flex items-center justify-center bg-white shrink-0 ${className}`}>
        <img
          src={logoSrc}
          alt={settings?.storeName || 'EHSAN COLLECTION'}
          className="h-12 w-auto max-w-[165px] object-contain bg-white select-none"
        />
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <span className={`inline-flex items-center justify-center bg-white shrink-0 ${className}`}>
        <img
          src={logoSrc}
          alt={settings?.storeName || 'EHSAN COLLECTION'}
          className="h-14 sm:h-16 lg:h-[74px] w-auto max-w-[230px] object-contain bg-white select-none"
        />
      </span>
    );
  }

  if (variant === 'footer') {
    return (
      <div
        className={`inline-flex items-center justify-center bg-white rounded-lg px-3.5 py-2 shadow-sm border border-[#C99A35]/30 ${className}`}
      >
        <img
          src={logoSrc}
          alt={settings?.storeName || 'EHSAN COLLECTION'}
          className="h-12 w-auto max-w-[180px] object-contain bg-white select-none"
        />
      </div>
    );
  }

  // Main luxury crest variant (About / Editorial Showcase)
  return (
    <div className={`inline-flex items-center justify-center bg-white p-4 ${className}`}>
      <img
        src={logoSrc}
        alt={`${settings?.storeName || 'EHSAN COLLECTION'} — Quality, Beauty & Trust.`}
        className="h-32 sm:h-40 w-auto max-w-[340px] object-contain bg-white select-none"
      />
    </div>
  );
}
