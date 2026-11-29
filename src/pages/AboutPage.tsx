import { useOutletContext } from 'react-router-dom';
import { AboutSection } from '../components/AboutSection';
import { TeamSection } from '../components/TeamSection';
import type { MainLayoutContext } from '../types/layoutContext';

export function AboutPage() {
  const { siteConfig } = useOutletContext<MainLayoutContext>();
  return (
    <div className="pt-4">
      <AboutSection siteConfig={siteConfig} />
      <TeamSection />
    </div>
  );
}
