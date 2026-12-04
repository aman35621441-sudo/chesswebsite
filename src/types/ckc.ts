export type UserRole =
  | 'player'
  | 'admin'
  | 'finance'
  | 'marketing'
  | 'tournament_manager'
  | 'coach'
  | 'custom';

export interface DowntimeConfig {
  enabled: boolean;
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  notifyUsers: boolean;
  lastNotifiedAt?: string;
  lastNotifiedCount?: number;
}

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  excerpt: string;
  content: string;
  coverImage: string;
  coverAlt: string;
  author: string;
  category: string;
  tags: string[];
  status: 'draft' | 'published';
  publishedAt: string;
  updatedAt: string;
}

export type PanelPermission =
  | 'players'
  | 'tournaments'
  | 'registrations'
  | 'finance'
  | 'inquiries'
  | 'academy'
  | 'announcements'
  | 'marketing'
  | 'cms'
  | 'certificates'
  | 'reports'
  | 'settings'
  | 'audit_logs'
  | 'team';

export type PlayerIdStatus = 'preview' | 'pending_verification' | 'verified';

export interface PlayerProfile {
  id: string;
  username?: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  fatherName?: string;
  motherName?: string;
  dateOfBirth?: string;
  aadhaarMasked?: string;
  district?: string;
  state?: string;
  address?: string;
  photoUploaded?: boolean;
  photoUrl?: string | null;
  showOnWebsite?: boolean;
  lichessUsername?: string | null;
  aadhaarUploaded?: boolean;
  photoPath?: string;
  aadhaarPhotoPath?: string;
  agreedToClubTerms?: boolean;
  agreedAtIso?: string;
  email: string;
  phone?: string;
  city?: string;
  birthYear?: number;
  role: UserRole;
  panelPermissions?: PanelPermission[];
  isActive?: boolean;
  department?: string;
  designation?: string;
  adminNotes?: string;
  /** Official permanent IDs generated server-side (`CKC-YYYY-NNNNNN`). */
  ckcPlayerId: string;
  playerIdStatus: PlayerIdStatus;
  createdAtIso: string;
}

export interface RegisterAccountPayload {
  firstName: string;
  lastName: string;
  fatherName: string;
  motherName: string;
  dateOfBirth: string;
  aadhaarNumber: string;
  district: string;
  state: string;
  address: string;
  playerPhotoDataUrl: string;
  aadhaarPhotoDataUrl: string;
  email: string;
  phone: string;
  password: string;
  agreedToClubTerms: boolean;
  emailVerificationToken?: string;
}

export interface AuthSession {
  mode: 'frontend_preview' | 'live_backend';
  token?: string;
  user: PlayerProfile;
}

export type PaymentGatewayId = 'offline' | 'razorpay' | 'cashfree' | 'phonepe' | 'payu';

export type PaymentVerificationState =
  | 'offline_pending'
  | 'pending_offline'
  | 'under_verification'
  | 'not_connected_phase_1'
  | 'pending_payment'
  | 'paid_verified'
  | 'cancelled';

export interface PrizeTier {
  rankLabel: string;
  cashInr: number | null;
  extras: string[];
  highlighted?: boolean;
}

export type TournamentStatus =
  | 'draft'
  | 'upcoming'
  | 'registration_open'
  | 'registration_closed'
  | 'full'
  | 'ongoing'
  | 'completed'
  | 'cancelled'
  | 'postponed';

export interface TournamentSponsorItem {
  name: string;
  tier?: string;
  note?: string;
}

export interface ManagedTournamentCategory {
  id: string;
  tournamentId: string;
  categoryKey: string;
  name: string;
  dayLabel: string;
  eventDate?: string;
  scheduleText?: string;
  registrationDeadline?: string;
  entryFeeInr: number;
  maxSeats?: number | null;
  minAge?: number | null;
  maxAge?: number | null;
  eligibilityNote: string;
  categoryPrizePoolInr: number;
  firstPrizeInr: number;
  secondPrizeInr: number;
  thirdPrizeInr: number;
  meritRecognition: string;
  isEnabled: boolean;
  registrationOpen: boolean;
  sortOrder: number;
  updatedAtIso: string;
  stats?: {
    totalCount: number;
    paidCount: number;
    pendingCount: number;
    waitlistCount: number;
    collectedInr: number;
  };
}

export interface ManagedTournament {
  id: string;
  slug?: string;
  title: string;
  seasonLabel?: string;
  description: string;
  organizer: string;
  contactEmail?: string;
  contactPhone?: string;
  posterUrl?: string;
  galleryUrls: string[];
  startDateLabel: string;
  startDateIso: string;
  registrationOpenAt?: string;
  registrationCloseAt?: string;
  venue: string;
  formatSummary: string;
  timeControl: string;
  rounds: string;
  rulesText?: string;
  eligibilityText?: string;
  capacity?: number | null;
  defaultFeeInr: number;
  prizePoolInr: number;
  prizeSummaryNote?: string;
  sponsors: TournamentSponsorItem[];
  status: TournamentStatus;
  isPublished: boolean;
  isFeatured: boolean;
  isArchived: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  categories: ManagedTournamentCategory[];
  stats?: {
    totalRegistrations: number;
    paidRegistrations: number;
    collectedRevenueInr: number;
  };
}

export interface TournamentCategory {
  id: string;
  dayLabel: string;
  name: string;
  eligibilityNote: string;
  entryFeeInr: number;
  categoryPrizePoolInr: number;
  top3Prizes: PrizeTier[];
  meritRecognition: string;
  eventDate?: string;
  scheduleText?: string;
  registrationDeadline?: string;
  maxSeats?: number | null;
  minAge?: number | null;
  maxAge?: number | null;
  registrationOpen?: boolean;
  registeredCount?: number;
}

export interface TournamentDetails {
  id: string;
  title: string;
  seasonLabel: string;
  organizer: string;
  startDateLabel: string;
  startDateIso: string;
  formatSummary: string;
  publishedTotalPrizeSummaryInr: number;
  categorySumNote: string;
  venueStatus: string;
  timeControlStatus: string;
  roundsStatus: string;
  registrationPhaseStatus: string;
  categories: TournamentCategory[];
  top10RuleSummary: string;
}

export interface TournamentInterestDraft {
  id: string;
  tournamentId: string;
  categoryId: TournamentCategory['id'];
  categoryName: string;
  entryFeeInr: number;
  playerName: string;
  email: string;
  phone: string;
  city: string;
  ckcPlayerId?: string | null;
  preferredPaymentGateway: PaymentGatewayId;
  orderId?: string;
  paymentState: PaymentVerificationState;
  registrationStatus?: RegistrationStatus;
  verificationMode?: string;
  gatewayConfigured?: boolean;
  isOfflinePayment?: boolean;
  isWaitlisted?: boolean;
  gatewayMessage?: string;
  createdAtIso: string;
}

export type RegistrationDraftStep = 'category' | 'details' | 'payment';

export interface TournamentRegistrationDraft {
  ownerScope?: string;
  userId?: string;
  tournamentId: string;
  categoryId: string;
  step: RegistrationDraftStep;
  playerName: string;
  email: string;
  phone: string;
  city: string;
  preferredGateway: PaymentGatewayId;
  couponCode: string;
  updatedAtMs: number;
  expiresAtMs: number;
}

export interface PlayerVerificationResponse {
  ckcPlayerId: string;
  formatValid: boolean;
  registered: boolean;
  playerName?: string;
  city?: string;
  status?: string;
  issuedAtIso?: string;
  message: string;
}

export interface AcademyWeekModule {
  week: number;
  title: string;
  sessionsCount: number;
  topics: string[];
}

export interface AcademyProgram {
  id: string;
  title: string;
  level: string;
  durationWeeks: number;
  totalSessions: number;
  sessionsPerWeek: number;
  sessionDurationMinutes: string;
  deliveryMode: string;
  batchDateStatus: string;
  summary: string;
  modules: AcademyWeekModule[];
}

export type AnnouncementCategory = 'Tournaments' | 'Academy' | 'Platform';

export interface AnnouncementItem {
  id: string;
  category: AnnouncementCategory;
  title: string;
  dateLabel: string;
  statusTag: string;
  summary: string;
  details: string[];
}

export type InquiryCategory =
  | 'General Inquiry'
  | 'Tournament Query'
  | 'CKC Academy Waitlist'
  | 'School / College Partnership'
  | 'Sponsorship';

export type MailRouteTarget = 'business@chessknightclub.in' | 'chessknightc@gmail.com';

export interface ContactInquiryPayload {
  id: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  category: InquiryCategory;
  targetMailbox: MailRouteTarget;
  message: string;
  submittedAtIso: string;
  deliveryMode: 'database_saved' | 'backend_saved' | 'local_preview_and_mailto';
}

export interface PolicyDocument {
  id: 'terms' | 'privacy' | 'refund';
  title: string;
  lastUpdated: string;
  sections: {
    heading: string;
    body: string;
  }[];
}

export type RegistrationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'waitlisted';

export interface AdminRegistrationRow {
  id: string;
  user_id: string | null;
  ckc_player_id: string | null;
  tournament_id?: string;
  category_id: string;
  category_name: string;
  entry_fee_inr: number;
  player_name: string;
  email: string;
  phone: string;
  city: string;
  preferred_gateway: string;
  order_id: string | null;
  payment_status: 'pending_payment' | 'paid_verified' | 'cancelled' | 'refunded';
  verification_mode: string;
  attendance_status?: 'pending' | 'present' | 'absent';
  is_waitlisted?: boolean | number;
  registration_status?: RegistrationStatus;
  admin_notes?: string | null;
  created_at: string;
}

export interface PlayerHistoryResponse {
  playerId: string;
  registrations: AdminRegistrationRow[];
  transactions: TransactionSummaryRow[];
  waitlist: AdminWaitlistRow[];
}

export interface AdminInquiryRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  category: string;
  target_mailbox: string;
  message: string;
  status: 'new' | 'in_progress' | 'contacted' | 'resolved';
  admin_note: string | null;
  created_at: string;
}

export interface AdminWaitlistRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  program_id: string;
  notes: string | null;
  status: 'waitlisted' | 'enrolled' | 'cancelled';
  created_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_user_id: string | null;
  actor_username: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  previous_value: Record<string, unknown> | string | null;
  new_value: Record<string, unknown> | string | null;
  ip_address: string | null;
  created_at: string;
}

export interface TransactionSummaryRow {
  id: string;
  registration_id: string;
  tournament_id?: string;
  player_name: string;
  player_email?: string;
  category_name: string;
  gateway: string;
  order_id: string;
  payment_id: string | null;
  amount_inr: number;
  status: string;
  refund_status?: string | null;
  verified_by_server: boolean | number;
  created_at: string;
}

export interface ExpenseRecord {
  id: string;
  tournament_id: string | null;
  category: string;
  amount_inr: number;
  expense_date: string;
  description: string;
  vendor: string | null;
  receipt_path: string | null;
  payment_method: string;
  payment_status: 'paid' | 'unpaid';
  is_archived: boolean | number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceIncomeRecord {
  id: string;
  tournament_id: string | null;
  source_type: 'sponsorship' | 'academy' | 'other';
  payer_name: string;
  amount_inr: number;
  income_date: string;
  reference_note: string | null;
  payment_method: string;
  status: 'received' | 'pending';
  created_by: string | null;
  created_at: string;
}

export interface RefundRecord {
  id: string;
  registration_id: string;
  ledger_id: string | null;
  tournament_id: string | null;
  amount_inr: number;
  reason: string;
  status: 'initiated' | 'processed';
  processed_by: string | null;
  created_at: string;
}

export interface TournamentFinancialReport {
  tournamentId: string;
  title: string;
  totalRegistrations: number;
  paidRegistrations: number;
  expectedRevenueInr: number;
  actualRevenueInr: number;
  sponsorshipInr: number;
  expensesInr: number;
  refundsInr: number;
  prizeCommitmentsInr: number;
  netProfitLossInr: number;
  categories: {
    categoryId: string;
    name: string;
    registrations: number;
    paidRegistrations: number;
    expectedInr: number;
    actualInr: number;
  }[];
}

export interface AdminFinanceOverviewResponse {
  summary: {
    totalIncomeInr: number;
    tournamentRevenueInr: number;
    academyRevenueInr: number;
    sponsorshipIncomeInr: number;
    otherIncomeInr: number;
    totalExpensesInr: number;
    paidExpensesInr: number;
    unpaidExpensesInr: number;
    pendingPaymentsInr: number;
    refundsTotalInr: number;
    netFinancialPositionInr: number;
  };
  transactions: TransactionSummaryRow[];
  expenses: ExpenseRecord[];
  incomes: FinanceIncomeRecord[];
  refunds: RefundRecord[];
  tournamentReports: TournamentFinancialReport[];
}

export interface DashboardChartPoint {
  dateLabel: string;
  registrations: number;
  collectedInr: number;
  pendingInr: number;
}

export interface CategoryBreakdownRow {
  categoryId: string;
  categoryName: string;
  total: number;
  confirmed: number;
  pending: number;
  collectedInr: number;
  expectedInr: number;
}

export interface AdminOverviewResponse {
  viewerRole: UserRole;
  viewerPermissions: PanelPermission[];
  storageEngine: string;
  metrics: {
    totalRegisteredPlayers: number;
    totalWebsiteUsers: number;
    totalTournamentRegistrations: number;
    confirmedRegistrations: number;
    pendingRegistrations: number;
    pendingRevenueInr: number;
    verifiedRevenueInr: number;
    totalExpensesInr: number;
    netBalanceInr: number;
    upcomingTournamentsCount: number;
    activeCoursesCount: number;
    totalInquiries: number;
    totalWaitlist: number;
    /** Legacy aliases for smooth compatibility */
    totalPlayers: number;
    totalRegistrations: number;
  };
  recentRegistrations: AdminRegistrationRow[];
  recentInquiries: AdminInquiryRow[];
  recentlyRegisteredPlayers: PlayerProfile[];
  recentTransactions: TransactionSummaryRow[];
  recentAdminActivity: AuditLogRow[];
  registrationChart: DashboardChartPoint[];
  categoryBreakdown: CategoryBreakdownRow[];
}

export interface SiteCmsFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface SiteCmsSponsorItem {
  name: string;
  tier: string;
  note?: string;
}

export interface SiteCmsNavItem {
  label: string;
  href: string;
  visible: boolean;
}

export interface SiteCmsConfig {
  branding: {
    clubName: string;
    shortName: string;
    tagline: string;
    domain: string;
    businessEmail: string;
    supportEmail: string;
    phone: string;
  };
  hero: {
    badgeText: string;
    headlinePrefix: string;
    headlineHighlight: string;
    headlineSuffix: string;
    subtitle: string;
    primaryCtaLabel: string;
    secondaryCtaLabel: string;
    bannerImageUrl: string;
    showCountdown: boolean;
  };
  marquee: {
    items: string[];
  };
  about: {
    eyebrow: string;
    title: string;
    leadParagraph: string;
    secondaryParagraph: string;
    ctaLabel: string;
  };
  faqs: SiteCmsFaqItem[];
  sponsors: SiteCmsSponsorItem[];
  navigation: SiteCmsNavItem[];
  footer: {
    description: string;
    copyrightText: string;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
  };
  sections: {
    showAbout: boolean;
    showTournaments: boolean;
    showAcademy: boolean;
    showPlayerId: boolean;
    showAnnouncements: boolean;
    showContact: boolean;
    showFaqs: boolean;
  };
  images?: SiteCmsImagesConfig;
}

export interface SiteCmsImagesConfig {
  logoUrl: string;
  heroBannerUrl: string;
  aboutImageUrl: string;
  aboutCard1Url: string;
  aboutCard2Url: string;
  aboutCard3Url: string;
  academyBannerUrl: string;
  contactBannerUrl: string;
  defaultTournamentPosterUrl: string;
  gallery1Url: string;
  gallery2Url: string;
  gallery3Url: string;
  gallery4Url: string;
  gallery5Url: string;
  gallery6Url: string;
  ogImageUrl: string;
}

export interface AdminCmsStateResponse {
  draft: SiteCmsConfig;
  published: SiteCmsConfig;
  hasUnpublishedChanges: boolean;
  updatedAtIso?: string;
  publishedAtIso?: string;
}

export type EmailTemplateKey =
  | 'welcome'
  | 'registration'
  | 'payment'
  | 'schedule_change'
  | 'winner_notice'
  | 'tournament_promo'
  | 'custom';

export type EmailTargetGroup =
  | 'single'
  | 'all_players'
  | 'confirmed_players'
  | 'pending_players'
  | 'category_u19'
  | 'category_u15'
  | 'category_u13'
  | 'category_open'
  | 'waitlist'
  | 'marketing_leads';

export interface MarketingLeadRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  source?: string;
  createdAtIso: string;
}

export interface EmailCampaignRecord {
  id: string;
  template_key: EmailTemplateKey;
  target_group: EmailTargetGroup;
  tournament_id: string | null;
  subject: string;
  body_text: string;
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  delivery_status: 'sent' | 'partial' | 'stored_smtp_unconfigured' | 'failed';
  recipient_sample: string[];
  error_summary: string | null;
  sent_by: string | null;
  created_at: string;
}

export interface AdminEmailCenterResponse {
  smtpStatus: {
    configured: boolean;
    host: string;
    port: number;
    user: string;
  };
  recipientCounts: Record<Exclude<EmailTargetGroup, 'single'>, number>;
  templates: Array<{
    key: EmailTemplateKey;
    label: string;
    subject: string;
    bodyText: string;
  }>;
  campaigns: EmailCampaignRecord[];
}

export interface TournamentResultRecord {
  id: string;
  tournament_id: string;
  category_key: string;
  registration_id: string | null;
  ckc_player_id: string | null;
  player_name: string;
  rank_position: number;
  score_points: string | null;
  cash_prize_inr: number;
  award_title: string;
  certificate_code: string;
  is_published: boolean | number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentRoundRecord {
  id: string;
  tournament_id: string;
  category_key: string;
  round_number: number;
  format: 'swiss' | 'round_robin' | 'knockout';
  status: 'paired' | 'in_progress' | 'completed';
  is_published: boolean | number;
  started_at: string | null;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface TournamentPairingRecord {
  id: string;
  round_id: string;
  tournament_id: string;
  category_key: string;
  round_number: number;
  board_number: number;
  white_registration_id: string | null;
  white_player_name: string;
  white_ckc_id: string | null;
  black_registration_id: string | null;
  black_player_name: string | null;
  black_ckc_id: string | null;
  is_bye: boolean | number;
  result: 'pending' | '1-0' | '0-1' | '0.5-0.5' | '1-0F' | '0-1F' | 'bye';
  white_points: number;
  black_points: number;
  pgn_text?: string | null;
  notes?: string | null;
  updated_at: string;
}

export interface TournamentStandingRow {
  registrationId: string;
  playerName: string;
  ckcPlayerId: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  byes: number;
  points: number;
  buchholz: number;
  buchholzCut1: number;
  sonnebornBerger: number;
  blackGames: number;
  rank: number;
}

export interface TournamentIncidentRecord {
  id: string;
  tournament_id: string;
  category_key: string | null;
  round_number: number | null;
  board_number: number | null;
  incident_type: 'protest' | 'fair_play' | 'clock_dispute' | 'late_arrival' | 'withdrawal' | 'equipment';
  player_name: string | null;
  ckc_player_id: string | null;
  description: string;
  resolution: string | null;
  status: 'open' | 'under_review' | 'resolved' | 'dismissed';
  reported_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentCouponRecord {
  id: string;
  code: string;
  tournament_id: string | null;
  discount_pct: number;
  discount_inr: number;
  max_uses: number | null;
  used_count: number;
  is_active: boolean | number;
  expires_at: string | null;
  created_at: string;
}

export interface ClubSettingsConfig {
  organizationName: string;
  registrationCode: string;
  allowPublicRegistrations: boolean;
  requireKycForTournament: boolean;
  maxRegistrationsPerEmail: number;
  certificateSignatoryName: string;
  certificateSignatoryTitle: string;
  maintenanceMode: boolean;
  maintenanceBannerText: string;
}

export interface AdminSettingsResponse {
  settings: ClubSettingsConfig;
  diagnostics: {
    storageEngine: string;
    hasExplicitJwtSecret: boolean;
    nodeEnv: string;
    smtpConfigured: boolean;
    smtpUser: string;
    gateways: {
      razorpay: boolean;
      cashfree: boolean;
      phonepe: boolean;
      payu: boolean;
    };
  };
}

export interface PlayerPortalStats {
  totalTournamentsPlayed: number;
  upcomingTournaments: number;
  confirmedRegistrations: number;
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  bestTournamentRank: number | null;
  totalMedals: number;
  certificatesEarned: number;
  academyCoursesEnrolled: number;
  learningProgressPct: number;
  pendingPayments: number;
}

export interface PlayerLeaderboardEntry {
  rank: number;
  ckcPlayerId: string | null;
  playerName: string;
  tournamentsCount: number;
  bestRank: number;
  totalPrizeInr: number;
  medalsCount: number;
  certificatesCount: number;
}

export interface PlayerPortalResponse {
  profile: PlayerProfile;
  photoDataUrl: string | null;
  stats: PlayerPortalStats;
  registrations: AdminRegistrationRow[];
  results: TournamentResultRecord[];
  livePairings?: TournamentPairingRecord[];
  leaderboard: PlayerLeaderboardEntry[];
  tournaments: ManagedTournament[];
  announcements: AnnouncementItem[];
  academyWaitlist: AdminWaitlistRow[];
  academyEnrollments?: StudentAcademyEnrollmentView[];
  academyCatalogue?: AcademyCatalogueCourse[];
  academyPuzzles?: AcademyPuzzleRecord[];
  academyPuzzleScore?: number;
  academySolvedPuzzleIds?: string[];
  academyLibrary?: AcademyLibraryRecord[];
  academyQuizzes?: AcademyQuizRecord[];
  academyQuizAttempts?: AcademyQuizAttemptRecord[];
  academyCertificates?: AcademyCertificateRecord[];
  academyLeaderboard?: Array<{ rank: number; studentName: string; ckcPlayerId: string | null; points: number }>;
  academyBadges?: Array<{ id: string; title: string; description: string; earned: boolean }>;
  academySkills?: { tactics: number; openings: number; endgames: number; fundamentals: number };
  inquiries: AdminInquiryRow[];
}

export interface AcademyPuzzleRecord {
  id: string;
  title: string;
  motif: string;
  fen: string;
  solution_move: string;
  points: number;
  hint: string | null;
  created_at: string;
}

export interface AcademyLibraryRecord {
  id: string;
  course_id: string | null;
  title: string;
  resource_type: 'pdf' | 'video' | 'pgn' | 'opening' | 'endgame' | 'worksheet';
  url: string;
  description: string;
  created_at: string;
}

export interface AcademyQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface AcademyQuizRecord {
  id: string;
  course_id: string;
  title: string;
  is_final_exam: boolean;
  passing_pct: number;
  questions_json: AcademyQuizQuestion[];
  created_at: string;
}

export interface AcademyQuizAttemptRecord {
  id: string;
  quiz_id: string;
  enrollment_id: string;
  score_pct: number;
  passed: boolean;
  attempted_at: string;
}

export interface AcademyCouponRecord {
  id: string;
  code: string;
  discount_type: 'percent' | 'flat_inr';
  discount_value: number;
  max_uses: number;
  used_count: number;
  is_active: boolean;
  created_at: string;
}

export interface AcademyCertificateRecord {
  id: string;
  enrollment_id: string;
  course_id: string;
  ckc_player_id: string | null;
  student_name: string;
  course_title: string;
  certificate_code: string;
  issued_at: string;
  revoked: boolean;
}

export interface AcademyReviewRecord {
  id: string;
  course_id: string;
  student_name: string;
  rating: number;
  review_text: string;
  created_at: string;
}

export interface AcademyModuleRecord {
  id: string;
  course_id: string;
  title: string;
  description: string;
  sort_order: number;
  created_at: string;
}

export interface AcademyLessonRecord {
  id: string;
  module_id: string;
  course_id: string;
  title: string;
  lesson_type: 'video' | 'live' | 'text' | 'interactive';
  objective: string;
  content_text: string;
  video_url: string | null;
  pgn_text: string | null;
  duration_minutes: number;
  sort_order: number;
  is_published: boolean;
  created_at: string;
}

export interface AcademyAssignmentRecord {
  id: string;
  batch_id: string;
  course_id: string;
  title: string;
  instructions: string;
  pgn_or_puzzle: string | null;
  due_date: string | null;
  max_marks: number;
  created_by: string | null;
  created_at: string;
}

export interface AcademySubmissionRecord {
  id: string;
  assignment_id: string;
  enrollment_id: string;
  student_name: string;
  student_email: string;
  submission_text: string;
  pgn_text: string | null;
  marks_awarded: number | null;
  coach_feedback: string | null;
  status: 'submitted' | 'graded';
  submitted_at: string;
  graded_at: string | null;
}

export interface AcademyCatalogueCourse {
  course: AcademyCourseRecord;
  modules: AcademyModuleRecord[];
  lessons: AcademyLessonRecord[];
  batches: Array<
    Omit<AcademyBatchRecord, 'rtmp_stream_key' | 'rtmp_ingest_url'> & {
      enrolledCount: number;
    }
  >;
}

export interface AcademyCourseRecord {
  id: string;
  title: string;
  level: string;
  description: string;
  duration_weeks: number;
  sessions_count: number;
  fee_inr: number;
  mrp_inr?: number | null;
  banner_url?: string | null;
  expiry_date?: string | null;
  coach_name?: string | null;
  status: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface AcademyBatchRecord {
  id: string;
  course_id: string;
  name: string;
  coach_name: string;
  coach_email: string | null;
  coach_user_id: string | null;
  schedule_text: string;
  start_date: string | null;
  end_date: string | null;
  max_seats: number;
  status: string;
  rtmp_ingest_url: string | null;
  rtmp_stream_key: string | null;
  playback_url: string | null;
  live_status: 'offline' | 'scheduled' | 'live' | 'ended';
  live_topic: string | null;
  live_notes: string | null;
  live_started_at: string | null;
  created_at: string;
}

export interface AcademyEnrollmentRecord {
  id: string;
  batch_id: string;
  course_id: string;
  user_id: string | null;
  ckc_player_id: string | null;
  student_name: string;
  student_email: string;
  student_phone: string | null;
  enrollment_status: 'active' | 'completed' | 'dropped';
  payment_status: 'pending' | 'paid' | 'waived';
  enrolled_at: string;
}

export interface AcademyAttendanceRecord {
  id: string;
  batch_id: string;
  enrollment_id: string;
  session_date: string;
  session_topic: string | null;
  status: 'present' | 'absent' | 'late' | 'excused';
  notes: string | null;
  created_at: string;
}

export interface AdminAcademyStateResponse {
  courses: AcademyCourseRecord[];
  batches: AcademyBatchRecord[];
  enrollments: AcademyEnrollmentRecord[];
  attendance: AcademyAttendanceRecord[];
  modules: AcademyModuleRecord[];
  lessons: AcademyLessonRecord[];
  assignments: AcademyAssignmentRecord[];
  submissions: AcademySubmissionRecord[];
  puzzles?: AcademyPuzzleRecord[];
  library?: AcademyLibraryRecord[];
  quizzes?: AcademyQuizRecord[];
  coupons?: AcademyCouponRecord[];
  certificates?: AcademyCertificateRecord[];
  reviews?: AcademyReviewRecord[];
  analytics?: {
    activeStudents: number;
    paidEnrollments: number;
    pendingEnrollments: number;
    academyRevenueInr: number;
    avgAttendancePct: number;
    certificatesIssued: number;
    puzzlesCount: number;
  };
  academySettings?: {
    minAttendanceForCertPct: number;
    minQuizForCertPct: number;
    allowSelfEnrollment: boolean;
  };
  waitlist: AdminWaitlistRow[];
  coaches: PlayerProfile[];
}

export interface StudentAcademyEnrollmentView {
  enrollmentId: string;
  courseId: string;
  courseTitle: string;
  courseLevel: string;
  feeInr: number;
  sessionsCount: number;
  batchId: string;
  batchName: string;
  coachName: string;
  coachEmail: string | null;
  scheduleText: string;
  enrollmentStatus: string;
  paymentStatus: string;
  enrolledAt: string;
  liveStatus: 'offline' | 'scheduled' | 'live' | 'ended';
  liveTopic: string | null;
  liveNotes: string | null;
  playbackUrl: string | null;
  modules: AcademyModuleRecord[];
  lessons: AcademyLessonRecord[];
  completedLessonIds: string[];
  assignments: AcademyAssignmentRecord[];
  submissions: AcademySubmissionRecord[];
  attendanceRecords: AcademyAttendanceRecord[];
  progressPct: number;
  attendancePct: number;
}

export type AppReleasePlatform = 'android' | 'ios';
export type AppReleaseChannel = 'production' | 'preview' | 'development';
export type AppReleaseUpdateType = 'ota' | 'apk' | 'play_store' | 'hybrid';
export type AppReleasePublicationStatus =
  | 'draft'
  | 'preview'
  | 'published'
  | 'withdrawn'
  | 'rolled_back';

export interface AppReleaseRecord {
  id: string;
  platform: AppReleasePlatform;
  distributionChannel: AppReleaseChannel;
  appVersion: string;
  nativeVersionCode: number;
  runtimeVersion: string;
  otaUpdateId: string | null;
  updateType: AppReleaseUpdateType;
  releaseNotes: string;
  apkDownloadUrl: string | null;
  playStoreUrl: string | null;
  apkChecksumSha256: string | null;
  downloadSizeBytes: number | null;
  minSupportedVersion: string;
  minSupportedVersionCode: number;
  isMandatory: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  publicationStatus: AppReleasePublicationStatus;
  rolloutPercentage: number;
  verifiedAt: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppUpdateEventRecord {
  id: string;
  releaseId: string | null;
  platform: AppReleasePlatform;
  distributionChannel: string;
  installedVersion: string;
  installedVersionCode: number;
  runtimeVersion: string | null;
  otaUpdateId: string | null;
  eventType:
    | 'check'
    | 'prompt_shown'
    | 'download_started'
    | 'install_launched'
    | 'ota_applied'
    | 'dismissed'
    | 'error';
  detail: string | null;
  createdAt: string;
}

export interface MobileMaintenanceConfig {
  enabled: boolean;
  message: string;
  updatedAt: string | null;
}

export interface AdminAppReleasesResponse {
  releases: AppReleaseRecord[];
  events: AppUpdateEventRecord[];
  maintenance: MobileMaintenanceConfig;
  analytics: {
    totalReleases: number;
    publishedReleases: number;
    previewReleases: number;
    byEvent: Record<string, number>;
    versionCounts: Record<string, number>;
  };
  schemaReady: boolean;
  storageMode: 'supabase_table' | 'site_settings_fallback';
  r2Enabled: boolean;
}

export interface AppControlConfig {
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  tagline: string;
  announcementBannerEnabled: boolean;
  announcementBannerText: string;
  announcementBannerTone: 'gold' | 'info' | 'warning';
  allowGuestMode: boolean;
  allowNewRegistrations: boolean;
  allowTournamentRegistration: boolean;
  enableAcademy: boolean;
  enableLivePairings: boolean;
  enableDigitalWallet: boolean;
  enableLichessTools: boolean;
  enableStaffWorkspace: boolean;
  enableQrCheckInScanner: boolean;
  enableBlogAndArticles: boolean;
  allowCoupons: boolean;
  requireBiometricForStaff: boolean;
  readOnlyMode: boolean;
  readOnlyMessage: string;
  defaultThemeMode: 'system' | 'dark' | 'light';
  allowPaymentGateways: {
    razorpay: boolean;
    cashfree: boolean;
    phonepe: boolean;
    payu: boolean;
  };
  supportEmail: string;
  supportPhone: string;
  whatsappInviteUrl: string;
  instagramHandle: string;
  officialWebsiteUrl: string;
  updatedAt: string | null;
  updatedBy: string | null;
}
