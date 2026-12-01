import React, { useState } from 'react';
import { useSiteConfig } from '../contexts/SiteConfigContext';

interface CkcLogoProps {
  /**
   * To replace the default vector emblem with your own logo file,
   * place your file at `public/images/ckc-logo.png` (or `.svg`) and pass
   * `customLogoSrc="/images/ckc-logo.png"`, or replace the default path below.
   */
  customLogoSrc?: string;
  size?: 'sm' | 'md' | 'lg';
}

const DEFAULT_CUSTOM_LOGO_PATH = '/images/ckc-logo.jpg';

export const CkcLogo: React.FC<CkcLogoProps> = ({
  customLogoSrc,
  size = 'md',
}) => {
  const { siteConfig } = useSiteConfig();
  const resolvedLogoSrc = customLogoSrc || siteConfig.images?.logoUrl || DEFAULT_CUSTOM_LOGO_PATH;
  const [customFailed, setCustomFailed] = useState(false);

  const dimensions =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-14 w-14' : 'h-10 w-10';

  if (resolvedLogoSrc && !customFailed) {
    return (
      <img
        src={resolvedLogoSrc}
        alt="Chess Knight Club emblem"
        onError={() => setCustomFailed(true)}
        className={`${dimensions} rounded-full object-cover border border-white/25 bg-black shadow-sm`}
      />
    );
  }

  return (
    <div
      className={`${dimensions} relative flex items-center justify-center rounded-full border border-white/30 bg-gradient-to-br from-white/15 to-black/80 shadow-[0_0_24px_rgba(255,255,255,0.14)]`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className="h-[72%] w-[72%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M20 3.5L32.5 8.8V19.2C32.5 27.1 27.1 33.2 20 36.5C12.9 33.2 7.5 27.1 7.5 19.2V8.8L20 3.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          fill="#09090B"
        />
        <path
          d="M25.5 28.2H13.8V26L16.3 24.2C17.2 23.5 17.7 22.4 17.5 21.3L17.1 19.1C16.2 19.4 15.1 19.7 14.1 19.6C13.2 19.5 12.6 18.8 12.8 17.9L14.2 14.5C14.7 13.3 15.8 12.3 17 11.8L17.6 9.8L20 11.1C22.4 11.3 24.5 12.8 25.4 15.1C26.2 17.2 25.9 19.8 24.7 21.9L23.9 23.4C23.5 24.1 23.7 25 24.4 25.5L25.5 26.3V28.2Z"
          fill="#FFFFFF"
          stroke="#D4D4D8"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <circle cx="17.8" cy="14.4" r="0.9" fill="#000000" />
      </svg>
    </div>
  );
};
