import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, Mail } from 'lucide-react';
import { DEFAULT_SITE_CMS_CONFIG } from '../data/cmsDefaults';
import { CLUB_INFO } from '../data/clubData';
import { PolicyDocument, SiteCmsConfig } from '../types/ckc';
import { CkcLogo } from './Logo';

interface FooterProps {
  siteConfig?: SiteCmsConfig;
  onOpenPolicy: (policyId: PolicyDocument['id']) => void;
}

export const Footer: React.FC<FooterProps> = ({
  siteConfig = DEFAULT_SITE_CMS_CONFIG,
  onOpenPolicy,
}) => {
  const footerNav = siteConfig.navigation.filter((n) => n.visible);
  return (
    <footer className="border-t border-white/10 bg-black/75 pb-10 pt-14 text-zinc-400 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 border-b border-white/10 pb-10 md:grid-cols-12">
          {/* Brand */}
          <div className="md:col-span-5">
            <div className="flex items-center gap-3">
              <CkcLogo size="lg" />
              <div>
                <p className="font-display text-lg font-bold text-white">
                  {siteConfig.branding.clubName}
                </p>
                <p className="font-mono-id text-[11px] uppercase tracking-[0.2em] text-zinc-300">
                  chessknightclub.in
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-zinc-400">
              {siteConfig.footer.description}
            </p>
          </div>

          {/* Navigation */}
          <div className="md:col-span-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-[0.18em] text-white">
              Explore
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              {footerNav.map((item) => {
                const toPath = item.href.startsWith('#')
                  ? item.href === '#home' || item.href === '#'
                    ? '/'
                    : `/${item.href.slice(1)}`
                  : item.href;
                return (
                  <li key={item.href}>
                    <Link to={toPath} className="hover:text-white">
                      {item.label}
                    </Link>
                  </li>
                );
              })}
              <li><Link to="/chess-tournaments" className="hover:text-white">Chess Tournaments India</Link></li>
              <li><Link to="/chess-tournaments/uttar-pradesh" className="hover:text-white">Uttar Pradesh Tournaments</Link></li>
              <li><Link to="/learn-chess" className="hover:text-white">Learn Chess</Link></li>
              <li><Link to="/blog" className="hover:text-white">Chess Blog &amp; Guides</Link></li>
              <li><Link to="/ckc-id" className="hover:text-white">CKC Player ID</Link></li>
              <li><Link to="/results" className="hover:text-white">Results &amp; Rankings</Link></li>
              <li><Link to="/download-app" className="font-semibold text-amber-300 hover:text-amber-200">Download Official APK</Link></li>
            </ul>
          </div>

          {/* Official Emails & Policies */}
          <div className="md:col-span-4">
            <h3 className="font-display text-xs font-bold uppercase tracking-[0.18em] text-white">
              Official Channels &amp; Policies
            </h3>
            <ul className="mt-3 space-y-2.5 text-xs">
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-white" />
                <a
                  href={`mailto:${siteConfig.branding.businessEmail}`}
                  className="font-mono-id font-medium text-zinc-200 hover:text-white"
                >
                  {siteConfig.branding.businessEmail}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-white" />
                <a
                  href={`mailto:${siteConfig.branding.supportEmail}`}
                  className="font-mono-id font-medium text-zinc-200 hover:text-white"
                >
                  {siteConfig.branding.supportEmail}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Globe className="h-3.5 w-3.5 text-white" />
                <a
                  href={CLUB_INFO.domain}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white"
                >
                  https://chessknightclub.in
                </a>
              </li>
            </ul>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenPolicy('terms')}
                className="text-xs font-medium text-zinc-300 underline-offset-4 hover:text-white hover:underline"
              >
                Terms &amp; Conditions
              </button>
              <span className="text-white/25">•</span>
              <button
                type="button"
                onClick={() => onOpenPolicy('privacy')}
                className="text-xs font-medium text-zinc-300 underline-offset-4 hover:text-white hover:underline"
              >
                Privacy Policy
              </button>
              <span className="text-white/25">•</span>
              <button
                type="button"
                onClick={() => onOpenPolicy('refund')}
                className="text-xs font-medium text-zinc-300 underline-offset-4 hover:text-white hover:underline"
              >
                Refund Policy
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-2 text-[11px] text-zinc-500 sm:flex-row sm:items-center">
          <p>{siteConfig.footer.copyrightText}</p>
          <p>Official CKC Player IDs &amp; structured competitive pathways.</p>
        </div>
      </div>
    </footer>
  );
};
