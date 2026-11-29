import { useNavigate, useOutletContext } from 'react-router-dom';
import { PlayerIdSection } from '../components/PlayerIdSection';
import { AcademySection } from '../components/AcademySection';
import type { MainLayoutContext } from '../types/layoutContext';

export function MembershipPage() {
  const { session, onOpenAuth } = useOutletContext<MainLayoutContext>();
  const navigate = useNavigate();

  return (
    <div className="pt-4">
      <PlayerIdSection session={session} onOpenAuth={onOpenAuth} />
      <AcademySection onSelectInquiryShortcut={() => navigate('/contact')} />
    </div>
  );
}
