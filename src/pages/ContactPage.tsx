import { useOutletContext } from 'react-router-dom';
import { ContactSection } from '../components/ContactSection';
import { SeoHead } from '../components/SeoHead';
import type { MainLayoutContext } from '../types/layoutContext';

export function ContactPage() {
  const {} = useOutletContext<MainLayoutContext>();
  return (
    <div className="pt-4">
      <SeoHead
        title="Contact Chess Knight Club — Tournament Support & Partnerships"
        description="Contact Chess Knight Club for tournament inquiries, school & college chess partnerships, academy waitlist, and sponsorships."
        canonicalUrl="https://www.chessknightclub.in/contact"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Contact', url: 'https://www.chessknightclub.in/contact' },
        ]}
      />
      <ContactSection />
    </div>
  );
}
