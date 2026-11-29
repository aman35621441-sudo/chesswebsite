import React, { createContext, useContext, useEffect, useState } from 'react';
import { ckcService } from '../services/ckcService';
import { SiteCmsConfig } from '../types/ckc';
import { DEFAULT_SITE_CMS_CONFIG } from '../data/cmsDefaults';

interface SiteConfigContextValue {
  siteConfig: SiteCmsConfig;
  refreshConfig: () => void;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  siteConfig: DEFAULT_SITE_CMS_CONFIG,
  refreshConfig: () => {},
});

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const [siteConfig, setSiteConfig] = useState<SiteCmsConfig>(DEFAULT_SITE_CMS_CONFIG);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    void ckcService.getPublicSiteConfig().then(setSiteConfig).catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    if (siteConfig.seo.metaTitle) document.title = siteConfig.seo.metaTitle;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && siteConfig.seo.metaDescription) {
      metaDesc.setAttribute('content', siteConfig.seo.metaDescription);
    }
  }, [siteConfig.seo.metaTitle, siteConfig.seo.metaDescription]);

  return (
    <SiteConfigContext.Provider value={{ siteConfig, refreshConfig: () => setRefreshKey((k) => k + 1) }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
