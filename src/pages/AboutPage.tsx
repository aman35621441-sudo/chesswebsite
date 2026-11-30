import { useOutletContext } from 'react-router-dom';
import { AboutSection } from '../components/AboutSection';
import { TeamSection } from '../components/TeamSection';
import { SeoHead } from '../components/SeoHead';
import type { MainLayoutContext } from '../types/layoutContext';

export function AboutPage() {
  const { siteConfig } = useOutletContext<MainLayoutContext>();
  return (
    <div className="pt-4">
      <SeoHead
        title="About Chess Knight Club (CKC) — Mission, Leadership & Chess Community"
        description="Learn about Chess Knight Club (CKC), our competitive standards, organizers, and mission to grow structured chess tournaments and coaching in India."
        canonicalUrl="https://www.chessknightclub.in/about"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'About', url: 'https://www.chessknightclub.in/about' },
        ]}
      />
      <AboutSection siteConfig={siteConfig} />
      <TeamSection />
    </div>
  );
}
