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

  return (
    <SiteConfigContext.Provider value={{ siteConfig, refreshConfig: () => setRefreshKey((k) => k + 1) }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
