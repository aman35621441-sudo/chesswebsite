import { useOutletContext } from 'react-router-dom';
import { AcademySection } from '../components/AcademySection';
import { ContactSection } from '../components/ContactSection';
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
      <AcademySection onSelectInquiryShortcut={handleSelectInquiryShortcut} />
      <ContactSection presetCategory={inquiryPreset.category} presetMessage={inquiryPreset.message} />
    </div>
  );
}
