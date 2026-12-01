import { useEffect } from 'react';
import { useSiteConfig } from '../contexts/SiteConfigContext';

export interface BreadcrumbItem {
  name: string;
  url: string;
}

interface SeoHeadProps {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: 'website' | 'article' | 'event';
  ogImage?: string;
  noindex?: boolean;
  breadcrumbs?: BreadcrumbItem[];
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

const DEFAULT_OG_IMAGE = 'https://www.chessknightclub.in/images/hero-chessboard.jpg';

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function SeoHead({
  title,
  description,
  canonicalUrl,
  ogType = 'website',
  ogImage,
  noindex = false,
  breadcrumbs,
  jsonLd,
}: SeoHeadProps) {
  const { siteConfig } = useSiteConfig();
  const resolvedOgImage = ogImage || siteConfig.images?.ogImageUrl || DEFAULT_OG_IMAGE;
  const resolvedLogo = siteConfig.images?.logoUrl || 'https://www.chessknightclub.in/images/ckc-logo.jpg';

  useEffect(() => {
    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    upsertLink('canonical', canonicalUrl);

    // Open Graph
    upsertMeta('property', 'og:site_name', 'Chess Knight Club (CKC)');
    upsertMeta('property', 'og:type', ogType === 'event' ? 'website' : ogType);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', resolvedOgImage);

    // Twitter / X
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', resolvedOgImage);

    // Structured Data (Organization + WebSite + BreadcrumbList + Page JSON-LD)
    const schemas: Array<Record<string, unknown>> = [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'Chess Knight Club',
        alternateName: 'CKC',
        url: 'https://www.chessknightclub.in',
        logo: resolvedLogo,
        email: 'business@chessknightclub.in',
        address: {
          '@type': 'PostalAddress',
          addressLocality: 'Firozabad',
          addressRegion: 'Uttar Pradesh',
          addressCountry: 'IN',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Chess Knight Club',
        url: 'https://www.chessknightclub.in',
      },
    ];

    if (breadcrumbs && breadcrumbs.length > 0) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((b, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: b.name,
          item: b.url,
        })),
      });
    }

    if (jsonLd) {
      if (Array.isArray(jsonLd)) {
        schemas.push(...jsonLd);
      } else {
        schemas.push(jsonLd);
      }
    }

    const scriptId = 'ckc-structured-data';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(schemas);
  }, [title, description, canonicalUrl, ogType, resolvedOgImage, resolvedLogo, noindex, breadcrumbs, jsonLd]);

  return null;
}
