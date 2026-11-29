import { AuthSession, PolicyDocument, SiteCmsConfig } from './ckc';

export interface MainLayoutContext {
  session: AuthSession | null;
  siteConfig: SiteCmsConfig;
  onOpenAuth: (mode: 'signin' | 'register') => void;
  onOpenTournamentRegister: (categoryId?: string, tournamentId?: string) => void;
  onOpenPolicy: (id: PolicyDocument['id']) => void;
  onSiteConfigChanged: () => void;
}
