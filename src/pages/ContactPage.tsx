import { useOutletContext } from 'react-router-dom';
import { ContactSection } from '../components/ContactSection';
import type { MainLayoutContext } from '../types/layoutContext';

export function ContactPage() {
  const {} = useOutletContext<MainLayoutContext>();
  return (
    <div className="pt-4">
      <ContactSection />
    </div>
  );
}
