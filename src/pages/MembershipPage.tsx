import { useNavigate, useOutletContext } from 'react-router-dom';
import { PlayerIdSection } from '../components/PlayerIdSection';
import { AcademySection } from '../components/AcademySection';
import { SeoHead } from '../components/SeoHead';
import type { MainLayoutContext } from '../types/layoutContext';

export function MembershipPage() {
  const { session, onOpenAuth } = useOutletContext<MainLayoutContext>();
  const navigate = useNavigate();

  return (
    <div className="pt-4">
      <SeoHead
        title="CKC Player ID & Membership — Official Chess Player Registration"
        description="Apply for or verify your official CKC Player ID and join structured Chess Knight Club membership and academy programs."
        canonicalUrl="https://www.chessknightclub.in/membership"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Membership & CKC ID', url: 'https://www.chessknightclub.in/membership' },
        ]}
      />
      <PlayerIdSection session={session} onOpenAuth={onOpenAuth} />
      <AcademySection onSelectInquiryShortcut={() => navigate('/contact')} />
    </div>
  );
}
