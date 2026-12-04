import {
  AcademyProgram,
  AnnouncementItem,
  PaymentGatewayId,
  PolicyDocument,
  TournamentDetails,
} from '../types/ckc';

export const CLUB_INFO = {
  name: 'Chess Knight Club',
  shortName: 'CKC',
  domain: 'https://chessknightclub.in',
  emails: {
    business: 'business@chessknightclub.in' as const,
    general: 'chessknightc@gmail.com' as const,
  },
  playerIdExample: 'CKC-2026-000001',
  playerIdPattern: /^CKC-\d{4}-\d{6}$/,
  currentPhaseLabel: 'Phase 1 • Public Portal & Pre-Registration Preview',
};

export const SUPPORTED_PAYMENT_GATEWAYS: {
  id: PaymentGatewayId;
  name: string;
  note: string;
}[] = [
  {
    id: 'offline',
    name: 'Pay Offline / At Venue (Recommended)',
    note: 'Complete registration immediately — pay via Cash, UPI, or Bank Transfer and verify with CKC desk',
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    note: 'Online gateway option (requires active Razorpay keys on server)',
  },
  {
    id: 'cashfree',
    name: 'Cashfree Payments',
    note: 'Online gateway option (requires active Cashfree keys on server)',
  },
  {
    id: 'phonepe',
    name: 'PhonePe PG',
    note: 'Online UPI merchant gateway option (requires active PhonePe keys)',
  },
  {
    id: 'payu',
    name: 'PayU India',
    note: 'Online gateway option with server-side signature check',
  },
];

export const MIND_MASTERS_SEASON_2: TournamentDetails = {
  id: 'mind-masters-open-s2',
  title: 'Mind Masters Open Chess Tournament',
  seasonLabel: 'Season 2',
  organizer: 'Chess Knight Club',
  startDateLabel: '3rd January 2027',
  startDateIso: '2027-01-03',
  formatSummary: '4-Day Format • 4 Categories (1 Category Featured Per Day)',
  publishedTotalPrizeSummaryInr: 16000,
  categorySumNote:
    'Published total prize pool summary is ₹16,000 (the four individual category breakdowns below sum to ₹16,500: ₹8,500 + ₹3,000 + ₹3,000 + ₹3,000).',
  venueStatus: 'To Be Confirmed — Venue details will be published prior to official entry opening.',
  timeControlStatus: 'To Be Confirmed — Official FIDE/club time control will be announced in the tournament circular.',
  roundsStatus: 'To Be Confirmed — Total Swiss/knockout rounds will be confirmed with the technical circular.',
  registrationPhaseStatus:
    'Pre-Registration Interest Open (Phase 1 Preview — Official paid entries activate with Phase 2 server-verified payment gateway)',
  top10RuleSummary:
    'Top 10 recognition in every category: 1st–3rd place receive Cash Prize + Medal + Certificate; 4th–10th place receive Medal + Certificate (no cash prize).',
  categories: [
    {
      id: 'u19',
      dayLabel: 'Day 1 • Starts 3rd January 2027',
      name: 'Under 19',
      eligibilityNote: 'Youth category for players meeting Under-19 tournament cutoff rules.',
      entryFeeInr: 300,
      categoryPrizePoolInr: 3000,
      top3Prizes: [
        { rankLabel: '1st Place', cashInr: 1500, extras: ['Medal', 'Certificate'] },
        { rankLabel: '2nd Place', cashInr: 1000, extras: ['Medal', 'Certificate'] },
        { rankLabel: '3rd Place', cashInr: 500, extras: ['Medal', 'Certificate'] },
      ],
      meritRecognition: '4th – 10th Place: Medal + Certificate (no cash prize)',
    },
    {
      id: 'u15',
      dayLabel: 'Day 2',
      name: 'Under 15',
      eligibilityNote: 'Junior category for players meeting Under-15 tournament cutoff rules.',
      entryFeeInr: 300,
      categoryPrizePoolInr: 3000,
      top3Prizes: [
        { rankLabel: '1st Place', cashInr: 1500, extras: ['Medal', 'Certificate'] },
        { rankLabel: '2nd Place', cashInr: 1000, extras: ['Medal', 'Certificate'] },
        { rankLabel: '3rd Place', cashInr: 500, extras: ['Medal', 'Certificate'] },
      ],
      meritRecognition: '4th – 10th Place: Medal + Certificate (no cash prize)',
    },
    {
      id: 'u13',
      dayLabel: 'Day 3',
      name: 'Under 13',
      eligibilityNote: 'Sub-junior category for players meeting Under-13 tournament cutoff rules.',
      entryFeeInr: 300,
      categoryPrizePoolInr: 3000,
      top3Prizes: [
        { rankLabel: '1st Place', cashInr: 1500, extras: ['Medal', 'Certificate'] },
        { rankLabel: '2nd Place', cashInr: 1000, extras: ['Medal', 'Certificate'] },
        { rankLabel: '3rd Place', cashInr: 500, extras: ['Medal', 'Certificate'] },
      ],
      meritRecognition: '4th – 10th Place: Medal + Certificate (no cash prize)',
    },
    {
      id: 'open',
      dayLabel: 'Day 4',
      name: 'Open Category',
      eligibilityNote: 'Open to all eligible players across age groups.',
      entryFeeInr: 400,
      categoryPrizePoolInr: 8500,
      top3Prizes: [
        {
          rankLabel: '1st Place',
          cashInr: 4000,
          extras: ['Medal', 'Certificate'],
          highlighted: true,
        },
        { rankLabel: '2nd Place', cashInr: 3000, extras: ['Medal', 'Certificate'] },
        { rankLabel: '3rd Place', cashInr: 1500, extras: ['Medal', 'Certificate'] },
      ],
      meritRecognition: '4th – 10th Place: Medal + Certificate (no cash prize)',
    },
  ],
};

export const CKC_ACADEMY_PROGRAM: AcademyProgram = {
  id: 'ckc-beginner-4week',
  title: 'CKC Beginner Foundation Program',
  level: 'Beginner Concept Curriculum',
  durationWeeks: 4,
  totalSessions: 12,
  sessionsPerWeek: 3,
  sessionDurationMinutes: '45–60 minutes',
  deliveryMode: 'Live Online Sessions',
  batchDateStatus: 'Active batch dates will be confirmed upon Academy launch.',
  summary:
    'A structured 4-week beginner chess concept designed around 12 live online sessions (3 sessions per week, 45–60 minutes each) to build board vision, rules fluency, tactical pattern recognition, and tournament readiness.',
  modules: [
    {
      week: 1,
      title: 'Board Mastery & Legal Foundations',
      sessionsCount: 3,
      topics: [
        'Algebraic notation, piece movement, and relative piece values',
        'Castling, en passant, promotion, and stalemate vs. checkmate',
        'Guided mini-games & board coordination drills',
      ],
    },
    {
      week: 2,
      title: 'Core Tactics & Pattern Vision',
      sessionsCount: 3,
      topics: [
        'Pins, forks, skewers, and discovered attacks',
        'Counting attackers vs. defenders & avoiding one-move blunders',
        'Live tactical puzzle review with coach feedback',
      ],
    },
    {
      week: 3,
      title: 'Opening Principles & Endgame Basics',
      sessionsCount: 3,
      topics: [
        'Center control, rapid development, and early king safety',
        'Fundamental checkmates (King + Queen, King + Rook)',
        'Pawn structure awareness & active piece placement',
      ],
    },
    {
      week: 4,
      title: 'Practical Play & Tournament Readiness',
      sessionsCount: 3,
      topics: [
        'Time management basics and tournament etiquette',
        'Supervised practice games with post-game review',
        'Preparing for your first structured CKC event',
      ],
    },
  ],
};

export const CLUB_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'ann-mm-s2-2027',
    category: 'Tournaments',
    title: 'Mind Masters Open Chess Tournament — Season 2 Scheduled for 3rd January 2027',
    dateLabel: 'Official Event Notice',
    statusTag: 'Upcoming • 4-Day Format',
    summary:
      'Chess Knight Club announces Mind Masters Open Chess Tournament — Season 2 starting 3rd January 2027 across Under 19, Under 15, Under 13, and Open categories.',
    details: [
      'Schedule order: Day 1 (Under 19), Day 2 (Under 15), Day 3 (Under 13), and Day 4 (Open Category).',
      'Entry fees: ₹300 for Under 19 / Under 15 / Under 13 and ₹400 for the Open Category.',
      'Open Category 1st Prize is ₹4,000 (out of ₹8,500 Open category pool). Youth categories each feature ₹3,000 in top-3 cash prizes, plus medals & certificates through 10th place.',
      'Venue, round count, and time control will be published in the official circular once finalized.',
    ],
  },
  {
    id: 'ann-player-id-arch',
    category: 'Platform',
    title: 'CKC Player ID Architecture & Phase 2 Registration System',
    dateLabel: 'Platform Update',
    statusTag: 'Architecture Preview',
    summary:
      'Every registered member will receive a backend-generated permanent CKC Player ID following the CKC-2026-000001 format once Phase 2 backend services go live.',
    details: [
      'Phase 1 showcases the official portal, tournament structure, Player ID format preview, and inquiry workflows.',
      'Phase 2 introduces authenticated player profiles, permanent server-issued CKC Player IDs, server-verified payments (Razorpay / Cashfree / PhonePe / PayU), and automated Zoho Mail confirmations.',
    ],
  },
  {
    id: 'ann-academy-concept',
    category: 'Academy',
    title: 'CKC Academy 4-Week Beginner Program Concept & Waitlist Open',
    dateLabel: 'Academy Notice',
    statusTag: 'Batch Dates Pending Launch',
    summary:
      'Interested learners and parents can now register interest for our 12-session live online beginner program (3 sessions/week, 45–60 minutes each).',
    details: [
      'Designed for newcomers building strong tactical habits and competitive confidence.',
      'Active batch start dates and seat confirmations will be shared directly with waitlisted applicants upon launch.',
    ],
  },
  {
    id: 'ann-partnerships',
    category: 'Platform',
    title: 'Institutional Partnerships & Sponsorship Desk Now Accepting Inquiries',
    dateLabel: 'Partnerships',
    statusTag: 'Schools • Colleges • Sponsors',
    summary:
      'Schools, colleges, and community sponsors looking to collaborate with Chess Knight Club can reach our partnerships desk directly.',
    details: [
      'Write to business@chessknightclub.in for school/college workshops, inter-institutional tournaments, or Mind Masters Season 2 sponsorship inquiries.',
      'General player queries can also be sent to chessknightc@gmail.com.',
    ],
  },
];

export const PHASE_2_MODULES = [
  {
    title: 'Auth & Player Profiles',
    description: 'Authenticated player dashboards with age-category tracking, event history, and profile verification.',
  },
  {
    title: 'Permanent CKC Player IDs',
    description: 'Atomic backend generation of unique permanent IDs in the CKC-YYYY-NNNNNN format (e.g., CKC-2026-000001).',
  },
  {
    title: 'Server-Verified Payments',
    description: 'Webhook and signature verification across Razorpay, Cashfree, PhonePe, or PayU before confirming any entry.',
  },
  {
    title: 'Role-Based Operations & Zoho Mail',
    description: 'Dedicated Admin, Finance, and Marketing views paired with Zoho Mail notifications via business@chessknightclub.in.',
  },
];

export const POLICY_DOCUMENTS: Record<PolicyDocument['id'], PolicyDocument> = {
  terms: {
    id: 'terms',
    title: 'Terms & Conditions',
    lastUpdated: 'Phase 1 Portal Release',
    sections: [
      {
        heading: '1. Platform Status & Scope',
        body: 'Chess Knight Club (chessknightclub.in) currently operates its Phase 1 informational and pre-registration preview portal. Official tournament entries and Academy enrollments become binding only after Phase 2 backend confirmation and verified fee settlement.',
      },
      {
        heading: '2. Tournament Rules & Eligibility',
        body: 'For Mind Masters Open Chess Tournament — Season 2 (starting 3rd January 2027), players must enter the category matching official age/eligibility criteria (Under 19, Under 15, Under 13, or Open). Specific venue, round count, and time control regulations will be detailed in the pre-event tournament circular.',
      },
      {
        heading: '3. Prize & Merit Distribution',
        body: 'In each category, Ranks 1st–3rd receive the announced cash prize, medal, and certificate. Ranks 4th–10th receive a medal and certificate (no cash prize). Fair-play standards apply to all rounds.',
      },
      {
        heading: '4. Official Communication',
        body: 'Official notices are published on chessknightclub.in or sent from business@chessknightclub.in and chessknightc@gmail.com.',
      },
    ],
  },
  privacy: {
    id: 'privacy',
    title: 'Privacy Policy',
    lastUpdated: 'Phase 1 Portal Release',
    sections: [
      {
        heading: '1. Data Collected in Phase 1',
        body: 'In this Phase 1 frontend preview, any preview sign-in profile, Player ID format preview, tournament interest draft, or contact draft is stored only in your browser local storage unless you explicitly choose to compose an email to our club mailboxes.',
      },
      {
        heading: '2. Planned Phase 2 Data Usage',
        body: 'When Phase 2 backend services launch, player details (name, contact information, birth year for youth category verification, and CKC Player ID) will be used strictly for tournament pairings, certificates, Academy coordination, and official club communications.',
      },
      {
        heading: '3. Payment Security',
        body: 'Chess Knight Club does not store raw card or UPI credentials. All future online payments will be processed by regulated payment gateways (such as Razorpay, Cashfree, PhonePe, or PayU) with server-side signature verification.',
      },
      {
        heading: '4. Contact for Data Requests',
        body: 'To request updates or deletion of submitted inquiry information, email business@chessknightclub.in or chessknightc@gmail.com.',
      },
    ],
  },
  refund: {
    id: 'refund',
    title: 'Refund Policy',
    lastUpdated: 'Phase 1 Portal Release',
    sections: [
      {
        heading: '1. No Live Online Payments in Phase 1',
        body: 'No live payment gateway is active on this Phase 1 preview site. Submitting a pre-registration interest draft does not charge any fee.',
      },
      {
        heading: '2. Upcoming Tournament Entry Policy (Phase 2)',
        body: 'Once server-verified payments open for Mind Masters Open Season 2 (₹300 youth categories / ₹400 Open category), full cancellation cutoffs and verified duplicate-payment refund timelines (typically 5–7 business days to original payment method) will be displayed prior to checkout.',
      },
      {
        heading: '3. Event Rescheduling or Cancellation',
        body: 'If Chess Knight Club reschedules or cancels an event or Academy batch prior to commencement, affected verified registrants will be eligible for a full refund or optional transfer to the rescheduled date.',
      },
      {
        heading: '4. Payment Support',
        body: 'For any billing or refund questions once paid registrations open, contact business@chessknightclub.in or chessknightc@gmail.com.',
      },
    ],
  },
};
