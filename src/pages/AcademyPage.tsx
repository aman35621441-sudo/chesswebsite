import { useOutletContext } from 'react-router-dom';
import { AcademySection } from '../components/AcademySection';
import { ContactSection } from '../components/ContactSection';
import { SeoHead } from '../components/SeoHead';
import { useState } from 'react';
import { InquiryCategory } from '../types/ckc';
import type { MainLayoutContext } from '../types/layoutContext';

export function AcademyPage() {
  const {} = useOutletContext<MainLayoutContext>();
  const [inquiryPreset, setInquiryPreset] = useState<{ category?: InquiryCategory; message?: string }>({});

  const handleSelectInquiryShortcut = (category: InquiryCategory, prefillNote: string) => {
    setInquiryPreset({ category, message: prefillNote });
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="pt-4">
      <SeoHead
        title="Chess Academy for Beginners & Coaching Programs | Chess Knight Club"
        description="Join Chess Knight Club Academy for structured beginner and intermediate chess coaching, live classes, tactical puzzles, and verified certificates."
        canonicalUrl="https://www.chessknightclub.in/academy"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Chess Academy', url: 'https://www.chessknightclub.in/academy' },
        ]}
      />
      <AcademySection onSelectInquiryShortcut={handleSelectInquiryShortcut} />
      <ContactSection presetCategory={inquiryPreset.category} presetMessage={inquiryPreset.message} />
    </div>
  );
}
