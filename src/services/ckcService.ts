import { CLUB_INFO } from '../data/clubData';
import {
  AcademyAssignmentRecord,
  AcademyAttendanceRecord,
  AcademyBatchRecord,
  AcademyCertificateRecord,
  AcademyCouponRecord,
  AcademyCourseRecord,
  AcademyEnrollmentRecord,
  AcademyLessonRecord,
  AcademyLibraryRecord,
  AcademyModuleRecord,
  AcademyPuzzleRecord,
  AcademyQuizAttemptRecord,
  AcademyQuizQuestion,
  AcademyQuizRecord,
  AcademyReviewRecord,
  AcademySubmissionRecord,
  AdminAcademyStateResponse,
  AdminAppReleasesResponse,
  AdminCmsStateResponse,
  AdminEmailCenterResponse,
  AdminFinanceOverviewResponse,
  AdminInquiryRow,
  AdminOverviewResponse,
  AdminRegistrationRow,
  AdminSettingsResponse,
  AdminWaitlistRow,
  AnnouncementCategory,
  AnnouncementItem,
  AppControlConfig,
  AppReleaseChannel,
  AppReleasePlatform,
  AppReleaseRecord,
  AppReleaseUpdateType,
  AuditLogRow,
  AuthSession,
  BlogArticle,
  ClubSettingsConfig,
  DowntimeConfig,
  MarketingLeadRecord,
  ContactInquiryPayload,
  EmailTargetGroup,
  EmailTemplateKey,
  ExpenseRecord,
  FinanceIncomeRecord,
  ManagedTournament,
  ManagedTournamentCategory,
  PanelPermission,
  PaymentGatewayId,
  PlayerHistoryResponse,
  PlayerPortalResponse,
  PlayerProfile,
  PlayerVerificationResponse,
  RegisterAccountPayload,
  RegistrationStatus,
  SiteCmsConfig,
  TournamentInterestDraft,
  TournamentRegistrationDraft,
  TournamentResultRecord,
  TournamentSponsorItem,
  TournamentStatus,
  UserRole,
} from '../types/ckc';

const STORAGE_KEYS = {
  session: 'ckc_auth_session_v2',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export function isValidCkcPlayerIdFormat(value: string): boolean {
  return CLUB_INFO.playerIdPattern.test(value.trim().toUpperCase());
}

export function hasStaffPanelAccess(user?: PlayerProfile | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'player') return true;
  return Array.isArray(user.panelPermissions) && user.panelPermissions.length > 0;
}

const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

const GET_CACHE = new Map<string, { expiresAt: number; data: unknown }>();
const IN_FLIGHT_GET = new Map<string, Promise<unknown>>();

async function cachedGet<T>(key: string, fetcher: () => Promise<T>, ttlMs = 60_000): Promise<T> {
  const now = Date.now();
  const cached = GET_CACHE.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }
  const existingFlight = IN_FLIGHT_GET.get(key);
  if (existingFlight) {
    return existingFlight as Promise<T>;
  }
  const promise = fetcher()
    .then((data) => {
      GET_CACHE.set(key, { expiresAt: Date.now() + ttlMs, data });
      return data;
    })
    .finally(() => {
      IN_FLIGHT_GET.delete(key);
    });
  IN_FLIGHT_GET.set(key, promise);
  return promise;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const session = safeReadJson<AuthSession | null>(STORAGE_KEYS.session, null);
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (session?.token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${session.token}`);
  }

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const ckcService = {
  getSession(): AuthSession | null {
    return safeReadJson<AuthSession | null>(STORAGE_KEYS.session, null);
  },

  async refreshSession(): Promise<AuthSession | null> {
    const existing = ckcService.getSession();
    return cachedGet(
      `auth:me:${existing?.token ? existing.token.slice(-12) : 'anon'}`,
      async () => {
        try {
          const data = await apiRequest<{
            mode: 'live_backend';
            token?: string;
            user: AuthSession['user'];
          }>('/api/auth/me');
          const token = data.token || existing?.token || '';
          if (!token) return null;
          const updated: AuthSession = {
            mode: 'live_backend',
            token,
            user: data.user,
          };
          safeWriteJson(STORAGE_KEYS.session, updated);
          return updated;
        } catch {
          if (existing?.token) {
            try {
              window.localStorage.removeItem(STORAGE_KEYS.session);
            } catch {
              // Ignore
            }
          }
          return null;
        }
      },
      60_000
    );
  },

  async registerAccount(params: RegisterAccountPayload): Promise<AuthSession> {
    const data = await apiRequest<{
      mode: 'live_backend';
      token: string;
      user: AuthSession['user'];
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(params),
    });

    const session: AuthSession = {
      mode: 'live_backend',
      token: data.token,
      user: data.user,
    };
    safeWriteJson(STORAGE_KEYS.session, session);
    return session;
  },

  sendRegistrationOtp(email: string): Promise<{
    ok: boolean;
    resendCooldownSeconds: number;
    mailStatus: string;
  }> {
    return apiRequest('/api/auth/register/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  verifyRegistrationOtp(params: {
    email: string;
    otp: string;
  }): Promise<{ verified: boolean; verificationToken: string }> {
    return apiRequest('/api/auth/register/verify-otp', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  sendPasswordResetOtp(email: string): Promise<{
    ok: boolean;
    resendCooldownSeconds: number;
    mailStatus: string;
  }> {
    return apiRequest('/api/auth/forgot-password/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  verifyPasswordResetOtp(params: {
    email: string;
    otp: string;
  }): Promise<{ verified: boolean; resetToken: string }> {
    return apiRequest('/api/auth/forgot-password/verify-otp', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  resetPasswordWithOtp(params: {
    email: string;
    resetToken: string;
    newPassword: string;
  }): Promise<{ ok: boolean }> {
    return apiRequest('/api/auth/forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async loginAccount(params: {
    identifier: string;
    password: string;
  }): Promise<AuthSession> {
    const data = await apiRequest<{
      mode: 'live_backend';
      token: string;
      user: AuthSession['user'];
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });

    const session: AuthSession = {
      mode: 'live_backend',
      token: data.token,
      user: data.user,
    };
    safeWriteJson(STORAGE_KEYS.session, session);
    return session;
  },

  signOut(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.session);
    } catch {
      // Ignore
    }
    try {
      void fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      }).catch(() => {});
    } catch {
      // Ignore
    }
  },

  async verifyPlayerId(ckcPlayerId: string): Promise<PlayerVerificationResponse> {
    const encoded = encodeURIComponent(ckcPlayerId.trim().toUpperCase());
    return apiRequest<PlayerVerificationResponse>(`/api/players/verify/${encoded}`);
  },

  async createTournamentRegistration(params: {
    tournamentId?: string;
    categoryId: string;
    playerName: string;
    email: string;
    phone: string;
    city: string;
    ckcPlayerIdInput?: string;
    preferredPaymentGateway: PaymentGatewayId;
    couponCode?: string;
  }): Promise<TournamentInterestDraft> {
    const data = await apiRequest<{ registration: TournamentInterestDraft }>(
      '/api/registrations',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return data.registration;
  },

  async createRazorpayOrder(params: {
    amount: number;
    currency?: string;
    receipt?: string;
  }): Promise<{ order_id: string; amount: number; currency: string; key_id: string }> {
    return apiRequest('/api/create-order', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async verifyRazorpayPayment(params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    registrationId?: string;
  }): Promise<{ ok: boolean; verified: boolean; order_id: string; payment_id: string }> {
    return apiRequest('/api/verify-payment', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  getApiBaseUrl(): string {
    return API_BASE;
  },

  async retryRazorpayOrder(params: {
    registrationId: string;
    email?: string;
  }): Promise<{
    alreadyPaid?: boolean;
    reconciled?: boolean;
    order_id: string;
    amount?: number;
    currency?: string;
    key_id?: string;
  }> {
    return apiRequest('/api/payments/retry-order', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async uploadTournamentProspectus(
    tournamentId: string,
    payload: { fileName: string; dataBase64: string; enabled?: boolean }
  ): Promise<{ ok: boolean; fileName: string; sizeBytes: number; enabled: boolean }> {
    return apiRequest(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/prospectus`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteTournamentProspectus(tournamentId: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/prospectus`, {
      method: 'DELETE',
    });
  },

  async deleteSeatingPlan(tournamentId: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/admin/tournaments/${encodeURIComponent(tournamentId)}/tables`, {
      method: 'DELETE',
    });
  },

  async deletePairing(pairingId: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/admin/pairings/${encodeURIComponent(pairingId)}`, {
      method: 'DELETE',
    });
  },

  async resetRoundPairings(roundId: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/admin/rounds/${encodeURIComponent(roundId)}/pairings`, {
      method: 'DELETE',
    });
  },

  async withdrawRegistration(registrationId: string): Promise<{ ok: boolean }> {
    return apiRequest(`/api/admin/registrations/${encodeURIComponent(registrationId)}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async getRegistrationDraft(tournamentId: string): Promise<TournamentRegistrationDraft | null> {
    if (!ckcService.getSession()) return null;
    try {
      const data = await apiRequest<{ draft: TournamentRegistrationDraft | null }>(
        `/api/tournaments/${encodeURIComponent(tournamentId)}/draft`
      );
      return data.draft ?? null;
    } catch {
      return null;
    }
  },

  async saveRegistrationDraft(
    tournamentId: string,
    draft: Partial<TournamentRegistrationDraft>,
    keepalive = false
  ): Promise<TournamentRegistrationDraft | null> {
    const session = ckcService.getSession();
    if (!session) return null;
    try {
      const res = await fetch(
        `${API_BASE}/api/tournaments/${encodeURIComponent(tournamentId)}/draft`,
        {
          method: 'PUT',
          credentials: 'include',
          keepalive,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify(draft),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { draft?: TournamentRegistrationDraft | null };
      return data.draft ?? null;
    } catch {
      return null;
    }
  },

  async deleteRegistrationDraft(tournamentId: string): Promise<void> {
    if (!ckcService.getSession()) return;
    await apiRequest(`/api/tournaments/${encodeURIComponent(tournamentId)}/draft`, {
      method: 'DELETE',
    }).catch(() => undefined);
  },

  async getPublicTournaments(): Promise<ManagedTournament[]> {
    return cachedGet('public_tournaments', async () => {
      const data = await apiRequest<{ tournaments: ManagedTournament[] }>(
        '/api/tournaments'
      );
      return data.tournaments;
    }, 45_000);
  },

  async getPublicSiteConfig(): Promise<SiteCmsConfig> {
    return cachedGet('public_site_config', async () => {
      const data = await apiRequest<{ config: SiteCmsConfig }>('/api/site-config');
      return data.config;
    }, 60_000);
  },

  async getPublicBlogArticles(): Promise<BlogArticle[]> {
    return cachedGet('public_blog_articles', async () => {
      const data = await apiRequest<{ articles: BlogArticle[] }>('/api/blog');
      return data.articles;
    }, 60_000);
  },

  async getPublicBlogArticle(slug: string): Promise<BlogArticle> {
    return cachedGet(`public_blog_${slug}`, async () => {
      const data = await apiRequest<{ article: BlogArticle }>(
        `/api/blog/${encodeURIComponent(slug)}`
      );
      return data.article;
    }, 60_000);
  },

  async getPublicRankings(page = 1, limit = 25): Promise<{
    rankings: Array<{
      rank: number;
      ckcPlayerId: string;
      fullName: string;
      district: string;
      state: string;
      fideRating: number | null;
    }>;
    page: number;
    limit: number;
    total: number;
  }> {
    return cachedGet(`public_rankings_${page}_${limit}`, () =>
      apiRequest(`/api/rankings?page=${page}&limit=${limit}`)
    , 60_000);
  },

  async getPublicTournamentResults(tournamentId: string): Promise<TournamentResultRecord[]> {
    const data = await apiRequest<{ results: TournamentResultRecord[] }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/results`
    );
    return data.results;
  },

  getPublicTournamentLive(
    tournamentId: string,
    categoryKey = 'open'
  ): Promise<{
    rounds: import('../types/ckc').TournamentRoundRecord[];
    pairings: import('../types/ckc').TournamentPairingRecord[];
    standings: import('../types/ckc').TournamentStandingRow[];
  }> {
    return apiRequest(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/live?categoryKey=${encodeURIComponent(categoryKey)}`
    );
  },

  verifyTournamentCertificate(code: string): Promise<{
    valid: boolean;
    certificate?: TournamentResultRecord & {
      tournament_title?: string;
      season_label?: string;
      start_date_label?: string;
    };
    message?: string;
  }> {
    return apiRequest(`/api/tournaments/certificates/verify/${encodeURIComponent(code)}`);
  },

  validateTournamentCoupon(payload: {
    code: string;
    tournamentId?: string;
    entryFeeInr: number;
  }): Promise<{
    valid: boolean;
    discountInr: number;
    finalFeeInr: number;
    error?: string;
  }> {
    return apiRequest('/api/tournaments/coupons/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getLichessDailyPuzzle(): Promise<Record<string, unknown>> {
    return apiRequest('/api/lichess/puzzle/daily');
  },

  getLichessCloudEval(fen: string): Promise<{
    available: boolean;
    knodes?: number;
    depth?: number;
    pvs?: Array<{ moves: string; cp?: number; mate?: number }>;
    message?: string;
  }> {
    return apiRequest(`/api/lichess/eval?fen=${encodeURIComponent(fen)}`);
  },

  getLichessUser(username: string): Promise<{
    user: Record<string, unknown>;
    recentGames: Array<Record<string, unknown>>;
  }> {
    return apiRequest(`/api/lichess/user/${encodeURIComponent(username)}`);
  },

  linkMyLichessAccount(username: string): Promise<{
    ok: boolean;
    lichessUsername: string;
    user: Record<string, unknown>;
  }> {
    return apiRequest('/api/player/lichess', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
  },

  getLichessTournament(type: 'arena' | 'swiss', id: string): Promise<{
    tournament: Record<string, unknown>;
    results: Array<Record<string, unknown>>;
  }> {
    return apiRequest(`/api/lichess/tournament/${type}/${encodeURIComponent(id)}`);
  },

  async submitInquiry(
    payload: Omit<
      ContactInquiryPayload,
      'id' | 'submittedAtIso' | 'deliveryMode'
    >
  ): Promise<ContactInquiryPayload> {
    return apiRequest<ContactInquiryPayload>('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getAnnouncements(): Promise<AnnouncementItem[]> {
    const data = await apiRequest<{ announcements: AnnouncementItem[] }>(
      '/api/announcements'
    );
    return data.announcements;
  },

  async getPublicTeam(): Promise<
    Array<{
      id: string;
      fullName: string;
      role: string;
      designation: string | null;
      department: string | null;
      email: string;
      photoUrl: string | null;
    }>
  > {
    const data = await apiRequest<{
      members: Array<{
        id: string;
        fullName: string;
        role: string;
        designation: string | null;
        department: string | null;
        email: string;
        photoUrl: string | null;
      }>;
    }>('/api/team');
    return data.members;
  },

  adminApi: {
    getOverview(): Promise<AdminOverviewResponse> {
      return apiRequest<AdminOverviewResponse>('/api/admin/overview');
    },

    async getPlayers(): Promise<PlayerProfile[]> {
      const data = await apiRequest<{ players: PlayerProfile[] }>('/api/admin/players');
      return data.players;
    },

    async createPlayer(params: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      phone?: string;
      fatherName?: string;
      motherName?: string;
      dateOfBirth?: string;
      district?: string;
      state?: string;
      address?: string;
      playerPhotoDataUrl?: string;
    }): Promise<PlayerProfile> {
      const data = await apiRequest<{ player: PlayerProfile }>('/api/admin/players', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      return data.player;
    },

    async updatePlayer(
      userId: string,
      updates: Partial<{
        firstName: string;
        lastName: string;
        fatherName: string;
        motherName: string;
        dateOfBirth: string;
        district: string;
        state: string;
        address: string;
        phone: string;
        playerIdStatus: 'verified' | 'pending_verification';
        isActive: boolean;
        adminNotes: string;
      }>
    ): Promise<PlayerProfile> {
      const data = await apiRequest<{ player: PlayerProfile }>(
        `/api/admin/players/${encodeURIComponent(userId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      return data.player;
    },

    getPlayerHistory(userId: string): Promise<PlayerHistoryResponse> {
      return apiRequest<PlayerHistoryResponse>(
        `/api/admin/players/${encodeURIComponent(userId)}/history`
      );
    },

    getUploadUrl(userId: string, kind: 'player_photo' | 'aadhaar_photo'): string {
      const token = ckcService.getSession()?.token ?? '';
      return `/api/admin/uploads/${encodeURIComponent(userId)}/${kind}?token=${encodeURIComponent(token)}`;
    },

    async getRegistrations(): Promise<AdminRegistrationRow[]> {
      const data = await apiRequest<{ registrations: AdminRegistrationRow[] }>(
        '/api/admin/registrations'
      );
      return data.registrations;
    },

    createRegistration(params: {
      tournamentId?: string;
      categoryId: string;
      playerName: string;
      email: string;
      phone: string;
      city: string;
      ckcPlayerId?: string;
      paymentStatus: 'pending_payment' | 'paid_verified' | 'cancelled';
    }): Promise<{ ok: boolean; id: string }> {
      return apiRequest('/api/admin/registrations', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    updateRegistration(
      id: string,
      updates: Partial<{
        playerName: string;
        email: string;
        phone: string;
        city: string;
        registrationStatus: RegistrationStatus;
        paymentStatus: 'pending_payment' | 'paid_verified' | 'cancelled';
        attendanceStatus: 'pending' | 'present' | 'absent';
        isWaitlisted: boolean;
        adminNotes: string;
      }>
    ): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/registrations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },

    deleteRegistration(id: string): Promise<{ ok: boolean; deletedId: string }> {
      return apiRequest(`/api/admin/registrations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    updateRegistrationStatus(
      id: string,
      paymentStatus: 'pending_payment' | 'paid_verified' | 'cancelled'
    ): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/registrations/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus }),
      });
    },

    recordOfflinePayment(
      id: string,
      payload: {
        amountInr: number;
        paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'offline';
        transactionReference?: string;
        paymentDate?: string;
        verificationStatus: 'paid_verified' | 'under_verification' | 'pending_payment';
        receiptNote?: string;
        autoApproveRegistration?: boolean;
        allowUpdate?: boolean;
      }
    ): Promise<{ ok: boolean; registration: AdminRegistrationRow }> {
      return apiRequest(`/api/admin/registrations/${encodeURIComponent(id)}/offline-payment`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async getInquiries(): Promise<AdminInquiryRow[]> {
      const data = await apiRequest<{ inquiries: AdminInquiryRow[] }>(
        '/api/admin/inquiries'
      );
      return data.inquiries;
    },

    updateInquiry(
      id: string,
      updates: { status?: AdminInquiryRow['status']; adminNote?: string }
    ): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },

    deleteInquiry(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async getWaitlist(): Promise<AdminWaitlistRow[]> {
      const data = await apiRequest<{ waitlist: AdminWaitlistRow[] }>(
        '/api/admin/waitlist'
      );
      return data.waitlist;
    },

    updateWaitlistStatus(
      id: string,
      status: AdminWaitlistRow['status']
    ): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/waitlist/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    },

    createAnnouncement(params: {
      category: AnnouncementCategory;
      title: string;
      dateLabel: string;
      statusTag: string;
      summary: string;
      details: string[];
    }): Promise<{ announcement: AnnouncementItem }> {
      return apiRequest('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },

    updateAnnouncement(
      id: string,
      updates: Partial<{
        category: AnnouncementCategory;
        title: string;
        dateLabel: string;
        statusTag: string;
        summary: string;
        details: string[];
      }>
    ): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/announcements/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },

    deleteAnnouncement(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/announcements/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async getTeamMembers(): Promise<PlayerProfile[]> {
      const data = await apiRequest<{ members: PlayerProfile[] }>('/api/admin/team');
      return data.members;
    },

    async createTeamMember(params: {
      fullName: string;
      username: string;
      email: string;
      password: string;
      role: Exclude<UserRole, 'player'>;
      panelPermissions: PanelPermission[];
      phone?: string;
      department?: string;
      designation?: string;
      photoUrl?: string;
      showOnWebsite?: boolean;
      adminNotes?: string;
      emailVerificationToken?: string;
    }): Promise<PlayerProfile> {
      const data = await apiRequest<{ member: PlayerProfile }>('/api/admin/team', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      return data.member;
    },

    async updateTeamMember(
      id: string,
      updates: Partial<{
        fullName: string;
        phone: string;
        adminNotes: string;
        role: UserRole;
        panelPermissions: PanelPermission[];
        isActive: boolean;
        newPassword: string;
        department: string;
        designation: string;
        photoUrl: string;
        showOnWebsite: boolean;
      }>
    ): Promise<PlayerProfile> {
      const data = await apiRequest<{ member: PlayerProfile }>(
        `/api/admin/team/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      return data.member;
    },

    revokeTeamMember(id: string): Promise<{ ok: boolean; member: PlayerProfile | null }> {
      return apiRequest(`/api/admin/team/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    getTeamMemberActivity(id: string): Promise<{ member: PlayerProfile; logs: AuditLogRow[] }> {
      return apiRequest(`/api/admin/team/${encodeURIComponent(id)}/activity`);
    },

    async getAuditLogs(limit = 100): Promise<AuditLogRow[]> {
      const data = await apiRequest<{ logs: AuditLogRow[] }>(
        `/api/admin/audit-logs?limit=${encodeURIComponent(String(limit))}`
      );
      return data.logs;
    },

    async getTournaments(): Promise<ManagedTournament[]> {
      const data = await apiRequest<{ tournaments: ManagedTournament[] }>(
        '/api/admin/tournaments'
      );
      return data.tournaments;
    },

    async createTournament(payload: {
      title: string;
      seasonLabel?: string;
      description: string;
      organizer?: string;
      contactEmail?: string;
      contactPhone?: string;
      posterDataUrl?: string;
      galleryDataUrls?: string[];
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
      sponsors?: TournamentSponsorItem[];
      status: TournamentStatus;
      isPublished: boolean;
      isFeatured: boolean;
      categories?: Array<{
        categoryKey: string;
        name: string;
        dayLabel: string;
        entryFeeInr: number;
        maxSeats?: number | null;
        firstPrizeInr?: number;
        secondPrizeInr?: number;
        thirdPrizeInr?: number;
      }>;
    }): Promise<ManagedTournament> {
      const data = await apiRequest<{ tournament: ManagedTournament }>(
        '/api/admin/tournaments',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return data.tournament;
    },

    async updateTournament(
      id: string,
      updates: Partial<{
        title: string;
        seasonLabel: string;
        description: string;
        organizer: string;
        contactEmail: string;
        contactPhone: string;
        posterDataUrl: string;
        galleryAddDataUrl: string;
        clearGallery: boolean;
        startDateLabel: string;
        startDateIso: string;
        registrationOpenAt: string;
        registrationCloseAt: string;
        venue: string;
        formatSummary: string;
        timeControl: string;
        rounds: string;
        rulesText: string;
        eligibilityText: string;
        capacity: number | null;
        defaultFeeInr: number;
        prizePoolInr: number;
        prizeSummaryNote: string;
        sponsors: TournamentSponsorItem[];
        status: TournamentStatus;
        isPublished: boolean;
        isFeatured: boolean;
        isArchived: boolean;
      }>
    ): Promise<ManagedTournament> {
      const data = await apiRequest<{ tournament: ManagedTournament }>(
        `/api/admin/tournaments/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      return data.tournament;
    },

    async deleteTournament(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/tournaments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async cloneTournament(
      id: string,
      title?: string
    ): Promise<{ tournament: ManagedTournament; categoriesCount: number }> {
      return apiRequest(`/api/admin/tournaments/${encodeURIComponent(id)}/clone`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
    },

    async addTournamentCategory(
      tournamentId: string,
      payload: {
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
        firstPrizeInr: number;
        secondPrizeInr: number;
        thirdPrizeInr: number;
        meritRecognition?: string;
      }
    ): Promise<ManagedTournamentCategory> {
      const data = await apiRequest<{ category: ManagedTournamentCategory }>(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/categories`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return data.category;
    },

    async updateTournamentCategory(
      tournamentId: string,
      categoryId: string,
      updates: Partial<{
        name: string;
        dayLabel: string;
        eventDate: string | null;
        scheduleText: string | null;
        registrationDeadline: string | null;
        entryFeeInr: number;
        maxSeats: number | null;
        minAge: number | null;
        maxAge: number | null;
        eligibilityNote: string;
        firstPrizeInr: number;
        secondPrizeInr: number;
        thirdPrizeInr: number;
        categoryPrizePoolInr: number;
        meritRecognition: string;
        isEnabled: boolean;
        registrationOpen: boolean;
      }>
    ): Promise<ManagedTournamentCategory> {
      const data = await apiRequest<{ category: ManagedTournamentCategory }>(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/categories/${encodeURIComponent(categoryId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      return data.category;
    },

    async updateRegistrationAttendance(
      regId: string,
      updates: {
        attendanceStatus?: 'pending' | 'present' | 'absent';
        isWaitlisted?: boolean;
      }
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/registrations/${encodeURIComponent(regId)}/attendance`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
    },

    getFinanceOverview(): Promise<AdminFinanceOverviewResponse> {
      return apiRequest<AdminFinanceOverviewResponse>('/api/admin/finance');
    },

    async createExpense(payload: {
      tournamentId?: string | null;
      category: string;
      amountInr: number;
      expenseDate: string;
      description: string;
      vendor?: string;
      paymentMethod: string;
      paymentStatus: 'paid' | 'unpaid';
      receiptDataUrl?: string;
    }): Promise<ExpenseRecord> {
      const data = await apiRequest<{ expense: ExpenseRecord }>(
        '/api/admin/finance/expenses',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return data.expense;
    },

    async updateExpense(
      id: string,
      updates: Partial<{
        tournamentId: string | null;
        category: string;
        amountInr: number;
        expenseDate: string;
        description: string;
        vendor: string;
        paymentMethod: string;
        paymentStatus: 'paid' | 'unpaid';
        isArchived: boolean;
        receiptDataUrl: string;
      }>
    ): Promise<ExpenseRecord> {
      const data = await apiRequest<{ expense: ExpenseRecord }>(
        `/api/admin/finance/expenses/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      return data.expense;
    },

    deleteExpense(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/finance/expenses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async createFinanceIncome(payload: {
      tournamentId?: string | null;
      sourceType: 'sponsorship' | 'academy' | 'other';
      payerName: string;
      amountInr: number;
      incomeDate: string;
      referenceNote?: string;
      paymentMethod: string;
      status: 'received' | 'pending';
    }): Promise<FinanceIncomeRecord> {
      const data = await apiRequest<{ income: FinanceIncomeRecord }>(
        '/api/admin/finance/income',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return data.income;
    },

    createRefund(payload: {
      registrationId: string;
      ledgerId?: string;
      amountInr: number;
      reason: string;
    }): Promise<{ ok: boolean }> {
      return apiRequest('/api/admin/finance/refunds', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getReceiptUrl(receiptPath: string): string {
      const filename = receiptPath.split('/').pop() ?? '';
      const token = ckcService.getSession()?.token ?? '';
      return `/api/admin/finance/receipts/${encodeURIComponent(filename)}?token=${encodeURIComponent(token)}`;
    },

    // Phase 6: Website Control Center (CMS) & Email Center
    getCmsState(): Promise<AdminCmsStateResponse> {
      return apiRequest('/api/admin/cms');
    },

    saveCmsDraft(payload: {
      draft: SiteCmsConfig;
      heroBannerDataUrl?: string;
    }): Promise<AdminCmsStateResponse> {
      return apiRequest('/api/admin/cms/draft', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    uploadCmsImage(slotKey: string, dataUrl: string): Promise<{ url: string }> {
      return apiRequest('/api/admin/cms/upload-image', {
        method: 'POST',
        body: JSON.stringify({ slotKey, dataUrl }),
      });
    },

    publishCmsSite(): Promise<AdminCmsStateResponse> {
      return apiRequest('/api/admin/cms/publish', {
        method: 'POST',
      });
    },

    async getBlogArticles(): Promise<BlogArticle[]> {
      const data = await apiRequest<{ articles: BlogArticle[] }>('/api/admin/blog');
      return data.articles;
    },

    async createBlogArticle(payload: Partial<BlogArticle>): Promise<BlogArticle> {
      const data = await apiRequest<{ article: BlogArticle }>('/api/admin/blog', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return data.article;
    },

    async updateBlogArticle(id: string, payload: Partial<BlogArticle>): Promise<BlogArticle> {
      const data = await apiRequest<{ article: BlogArticle }>(
        `/api/admin/blog/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      return data.article;
    },

    async deleteBlogArticle(id: string): Promise<void> {
      await apiRequest(`/api/admin/blog/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async getDowntimeConfig(): Promise<DowntimeConfig> {
      const data = await apiRequest<{ downtime: DowntimeConfig }>('/api/admin/downtime');
      return data.downtime;
    },

    async saveDowntimeConfig(
      payload: DowntimeConfig & { sendEmailsNow?: boolean }
    ): Promise<{ downtime: DowntimeConfig; emailsSentCount?: number }> {
      return apiRequest('/api/admin/downtime', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    discardCmsDraft(): Promise<AdminCmsStateResponse> {
      return apiRequest('/api/admin/cms/discard', {
        method: 'POST',
      });
    },

    getEmailCenter(): Promise<AdminEmailCenterResponse> {
      return apiRequest('/api/admin/emails');
    },

    verifySmtpConnection(): Promise<{
      configured: boolean;
      verified: boolean;
      host: string;
      port: number;
      user: string;
      error?: string;
    }> {
      return apiRequest('/api/admin/emails/verify-smtp', {
        method: 'POST',
      });
    },

    sendEmailCampaign(payload: {
      templateKey: EmailTemplateKey;
      targetGroup: EmailTargetGroup;
      tournamentId?: string;
      singleEmail?: string;
      subject: string;
      bodyText: string;
      imageUrl?: string;
      leadIds?: string[];
      confirmRecipientCount: number;
    }): Promise<{ campaign: AdminEmailCenterResponse['campaigns'][number] }> {
      return apiRequest('/api/admin/emails/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async getMarketingLeads(): Promise<MarketingLeadRecord[]> {
      const data = await apiRequest<{ leads: MarketingLeadRecord[] }>('/api/admin/marketing/leads');
      return data.leads;
    },

    addMarketingLeads(
      leads: Array<{ name: string; email: string; phone?: string; city?: string; source?: string }>
    ): Promise<{ leads: MarketingLeadRecord[]; addedCount: number; skippedCount: number }> {
      return apiRequest('/api/admin/marketing/leads', {
        method: 'POST',
        body: JSON.stringify({ leads }),
      });
    },

    deleteMarketingLead(id: string): Promise<{ ok: boolean; leads: MarketingLeadRecord[] }> {
      return apiRequest(`/api/admin/marketing/leads/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    // Phase 8: Results, Top-10 Certificates & Club Settings
    async getTournamentResults(tournamentId?: string): Promise<TournamentResultRecord[]> {
      const qs = tournamentId
        ? `?tournamentId=${encodeURIComponent(tournamentId)}`
        : '';
      const data = await apiRequest<{ results: TournamentResultRecord[] }>(
        `/api/admin/results${qs}`
      );
      return data.results;
    },

    async upsertTournamentResult(payload: {
      tournamentId: string;
      categoryKey: string;
      registrationId?: string | null;
      ckcPlayerId?: string | null;
      playerName: string;
      rankPosition: number;
      scorePoints?: string;
      cashPrizeInr?: number;
      awardTitle?: string;
      notes?: string;
    }): Promise<{ result: TournamentResultRecord }> {
      return apiRequest('/api/admin/results', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    publishCategoryResults(payload: {
      tournamentId: string;
      categoryKey: string;
      isPublished: boolean;
    }): Promise<{ ok: boolean; count: number }> {
      return apiRequest('/api/admin/results/publish', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteTournamentResult(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/results/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    getTournamentRounds(
      tournamentId: string,
      categoryKey: string
    ): Promise<{
      rounds: import('../types/ckc').TournamentRoundRecord[];
      pairings: import('../types/ckc').TournamentPairingRecord[];
      standings: import('../types/ckc').TournamentStandingRow[];
    }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/rounds?categoryKey=${encodeURIComponent(categoryKey)}`
      );
    },

    generateTournamentRound(
      tournamentId: string,
      payload: {
        categoryKey: string;
        format: 'swiss' | 'round_robin' | 'knockout';
        excludeRegistrationIds?: string[];
      }
    ): Promise<{
      round: import('../types/ckc').TournamentRoundRecord;
      pairings: import('../types/ckc').TournamentPairingRecord[];
    }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/rounds/generate`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
    },

    updatePairingResult(
      pairingId: string,
      payload: {
        result?: 'pending' | '1-0' | '0-1' | '0.5-0.5' | '1-0F' | '0-1F' | 'bye';
        pgnText?: string;
        notes?: string;
      }
    ): Promise<{ pairing: import('../types/ckc').TournamentPairingRecord }> {
      return apiRequest(`/api/admin/pairings/${encodeURIComponent(pairingId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    publishTournamentRound(
      roundId: string,
      isPublished: boolean
    ): Promise<{ round: import('../types/ckc').TournamentRoundRecord }> {
      return apiRequest(`/api/admin/rounds/${encodeURIComponent(roundId)}/publish`, {
        method: 'POST',
        body: JSON.stringify({ isPublished }),
      });
    },

    deleteTournamentRound(roundId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/rounds/${encodeURIComponent(roundId)}`, {
        method: 'DELETE',
      });
    },

    syncStandingsToResults(
      tournamentId: string,
      categoryKey: string
    ): Promise<{ ok: boolean; syncedCount: number }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/standings/sync-results`,
        {
          method: 'POST',
          body: JSON.stringify({ categoryKey }),
        }
      );
    },

    checkInRegistration(payload: {
      query: string;
      tournamentId?: string;
    }): Promise<{ ok: boolean; registration: AdminRegistrationRow }> {
      return apiRequest('/api/admin/registrations/checkin', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getTournamentIncidents(
      tournamentId: string
    ): Promise<{ incidents: import('../types/ckc').TournamentIncidentRecord[] }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/incidents`
      );
    },

    createTournamentIncident(
      tournamentId: string,
      payload: {
        categoryKey?: string;
        roundNumber?: number;
        boardNumber?: number;
        incidentType: 'protest' | 'fair_play' | 'clock_dispute' | 'late_arrival' | 'withdrawal' | 'equipment';
        playerName?: string;
        ckcPlayerId?: string;
        description: string;
      }
    ): Promise<{ incident: import('../types/ckc').TournamentIncidentRecord }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/incidents`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
    },

    updateTournamentIncident(
      incidentId: string,
      payload: { status?: 'open' | 'under_review' | 'resolved' | 'dismissed'; resolution?: string }
    ): Promise<{ incident: import('../types/ckc').TournamentIncidentRecord }> {
      return apiRequest(`/api/admin/incidents/${encodeURIComponent(incidentId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    getTournamentCoupons(): Promise<{
      coupons: import('../types/ckc').TournamentCouponRecord[];
    }> {
      return apiRequest('/api/admin/tournaments/coupons');
    },

    createTournamentCoupon(payload: {
      code: string;
      tournamentId?: string;
      discountPct?: number;
      discountInr?: number;
      maxUses?: number;
      expiresAt?: string;
    }): Promise<{ coupon: import('../types/ckc').TournamentCouponRecord }> {
      return apiRequest('/api/admin/tournaments/coupons', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateTournamentCoupon(
      couponId: string,
      payload: {
        isActive?: boolean;
        discountPct?: number;
        discountInr?: number;
        maxUses?: number | null;
        expiresAt?: string | null;
      }
    ): Promise<{ coupon: import('../types/ckc').TournamentCouponRecord }> {
      return apiRequest(`/api/admin/tournaments/coupons/${encodeURIComponent(couponId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    deleteTournamentCoupon(couponId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/tournaments/coupons/${encodeURIComponent(couponId)}`, {
        method: 'DELETE',
      });
    },

    getLichessStatus(): Promise<{
      configured: boolean;
      valid: boolean;
      username?: string;
      url?: string;
      teams?: Array<{ id: string; name: string }>;
      message?: string;
    }> {
      return apiRequest('/api/admin/lichess/status');
    },

    importLichessDailyPuzzle(): Promise<{ puzzle: AcademyPuzzleRecord }> {
      return apiRequest('/api/admin/lichess/puzzles/import-daily', {
        method: 'POST',
      });
    },

    importLichessStudy(payload: {
      studyId: string;
      title?: string;
      courseId?: string;
    }): Promise<{ item: AcademyLibraryRecord; studyUrl: string }> {
      return apiRequest('/api/admin/lichess/study/import', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    createLichessTournament(payload: {
      format: 'arena' | 'swiss';
      name: string;
      teamId?: string;
      ckcTournamentId?: string;
      clockMinutes: number;
      clockIncrement: number;
      durationMinutes?: number;
      nbRounds?: number;
      rated?: boolean;
      description?: string;
    }): Promise<{ ok: boolean; lichessId: string; lichessUrl: string }> {
      return apiRequest('/api/admin/lichess/tournaments/create', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getAdminSettings(): Promise<AdminSettingsResponse> {
      return apiRequest('/api/admin/settings');
    },

    saveAdminSettings(settings: ClubSettingsConfig): Promise<AdminSettingsResponse> {
      return apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ settings }),
      });
    },

    changeMyPassword(payload: {
      currentPassword: string;
      newPassword: string;
    }): Promise<{ ok: boolean }> {
      return apiRequest('/api/admin/settings/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    getAcademy(): Promise<AdminAcademyStateResponse> {
      return apiRequest('/api/admin/academy');
    },

    createAcademyCourse(payload: {
      title: string;
      level: string;
      description: string;
      durationWeeks: number;
      sessionsCount: number;
      feeInr: number;
      mrpInr?: number | null;
      bannerUrl?: string;
      expiryDate?: string;
      coachName?: string;
      status?: string;
      isPublished?: boolean;
    }): Promise<{ course: AcademyCourseRecord }> {
      return apiRequest('/api/admin/academy/courses', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateAcademyCourse(
      courseId: string,
      payload: Partial<{
        title: string;
        level: string;
        description: string;
        durationWeeks: number;
        sessionsCount: number;
        feeInr: number;
        mrpInr: number | null;
        bannerUrl: string;
        expiryDate: string;
        coachName: string;
        status: string;
        isPublished: boolean;
      }>
    ): Promise<{ course: AcademyCourseRecord }> {
      return apiRequest(`/api/admin/academy/courses/${encodeURIComponent(courseId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    deleteAcademyCourse(courseId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/academy/courses/${encodeURIComponent(courseId)}`, {
        method: 'DELETE',
      });
    },

    createAcademyBatch(payload: {
      courseId: string;
      name: string;
      coachName: string;
      coachEmail?: string;
      coachUserId?: string;
      scheduleText: string;
      startDate?: string;
      maxSeats: number;
      rtmpIngestUrl?: string;
      playbackUrl?: string;
    }): Promise<{ batch: AcademyBatchRecord }> {
      return apiRequest('/api/admin/academy/batches', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateAcademyBatch(
      batchId: string,
      payload: Partial<{
        name: string;
        coachName: string;
        coachEmail: string;
        scheduleText: string;
        maxSeats: number;
        status: string;
      }>
    ): Promise<{ batch: AcademyBatchRecord }> {
      return apiRequest(`/api/admin/academy/batches/${encodeURIComponent(batchId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    deleteAcademyBatch(batchId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/academy/batches/${encodeURIComponent(batchId)}`, {
        method: 'DELETE',
      });
    },

    setBatchLiveState(
      batchId: string,
      payload: {
        liveStatus: 'offline' | 'scheduled' | 'live' | 'ended';
        rtmpIngestUrl?: string;
        rtmpStreamKey?: string;
        playbackUrl?: string;
        liveTopic?: string;
        liveNotes?: string;
      }
    ): Promise<{ batch: AcademyBatchRecord }> {
      return apiRequest(`/api/admin/academy/batches/${encodeURIComponent(batchId)}/live`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    createAcademyEnrollment(payload: {
      batchId: string;
      courseId: string;
      studentName: string;
      studentEmail: string;
      studentPhone?: string;
      ckcPlayerId?: string;
    }): Promise<{ enrollment: AcademyEnrollmentRecord }> {
      return apiRequest('/api/admin/academy/enrollments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    markAcademyAttendance(payload: {
      batchId: string;
      enrollmentId: string;
      sessionDate: string;
      sessionTopic?: string;
      status: 'present' | 'absent' | 'late' | 'excused';
    }): Promise<{ attendance: AcademyAttendanceRecord }> {
      return apiRequest('/api/admin/academy/attendance', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    createAcademyModule(payload: {
      courseId: string;
      title: string;
      description?: string;
      sortOrder?: number;
    }): Promise<{ module: AcademyModuleRecord }> {
      return apiRequest('/api/admin/academy/modules', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteAcademyModule(moduleId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/academy/modules/${encodeURIComponent(moduleId)}`, {
        method: 'DELETE',
      });
    },

    createAcademyLesson(payload: {
      moduleId: string;
      courseId: string;
      title: string;
      lessonType: 'video' | 'live' | 'text' | 'interactive';
      objective?: string;
      contentText?: string;
      videoUrl?: string;
      pgnText?: string;
      durationMinutes?: number;
    }): Promise<{ lesson: AcademyLessonRecord }> {
      return apiRequest('/api/admin/academy/lessons', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    deleteAcademyLesson(lessonId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/academy/lessons/${encodeURIComponent(lessonId)}`, {
        method: 'DELETE',
      });
    },

    sendBatchClassReminder(batchId: string, message?: string): Promise<{ ok: boolean; sentCount: number; totalEnrolled: number }> {
      return apiRequest(`/api/admin/academy/batches/${encodeURIComponent(batchId)}/remind`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
    },

    updateAcademyEnrollment(id: string, payload: { batchId?: string; enrollmentStatus?: string; paymentStatus?: string }): Promise<{ enrollment: AcademyEnrollmentRecord }> {
      return apiRequest(`/api/admin/academy/enrollments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    createAcademyAssignment(payload: {
      batchId: string;
      courseId: string;
      title: string;
      instructions: string;
      pgnOrPuzzle?: string;
      dueDate?: string;
      maxMarks?: number;
    }): Promise<{ assignment: AcademyAssignmentRecord }> {
      return apiRequest('/api/admin/academy/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    gradeAcademySubmission(id: string, payload: { marksAwarded: number; coachFeedback: string }): Promise<{ submission: AcademySubmissionRecord }> {
      return apiRequest(`/api/admin/academy/submissions/${encodeURIComponent(id)}/grade`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    createAcademyPuzzle(payload: { title: string; motif: string; fen: string; solutionMove: string; points: number; hint?: string }): Promise<{ puzzle: AcademyPuzzleRecord }> {
      return apiRequest('/api/admin/academy/puzzles', { method: 'POST', body: JSON.stringify(payload) });
    },

    createAcademyLibraryItem(payload: { courseId?: string; title: string; resourceType: string; url: string; description?: string }): Promise<{ resource: AcademyLibraryRecord }> {
      return apiRequest('/api/admin/academy/library', { method: 'POST', body: JSON.stringify(payload) });
    },

    createAcademyQuiz(payload: { courseId: string; title: string; isFinalExam: boolean; passingPct: number; questions: AcademyQuizQuestion[] }): Promise<{ quiz: AcademyQuizRecord }> {
      return apiRequest('/api/admin/academy/quizzes', { method: 'POST', body: JSON.stringify(payload) });
    },

    createAcademyCoupon(payload: { code: string; discountType: 'percent' | 'flat_inr'; discountValue: number; maxUses: number }): Promise<{ coupon: AcademyCouponRecord }> {
      return apiRequest('/api/admin/academy/coupons', { method: 'POST', body: JSON.stringify(payload) });
    },

    issueAcademyCertificate(enrollmentId: string): Promise<{ certificate: AcademyCertificateRecord }> {
      return apiRequest('/api/admin/academy/certificates/issue', { method: 'POST', body: JSON.stringify({ enrollmentId }) });
    },

    saveAcademySettings(settings: { minAttendanceForCertPct: number; minQuizForCertPct: number; allowSelfEnrollment: boolean }): Promise<{ ok: boolean }> {
      return apiRequest('/api/admin/academy/settings', { method: 'PATCH', body: JSON.stringify({ settings }) });
    },

    getAppReleases(): Promise<AdminAppReleasesResponse> {
      return apiRequest('/api/admin/app-releases');
    },

    createAppRelease(payload: {
      platform: AppReleasePlatform;
      distributionChannel: AppReleaseChannel;
      appVersion: string;
      nativeVersionCode: number;
      runtimeVersion: string;
      otaUpdateId?: string | null;
      updateType: AppReleaseUpdateType;
      releaseNotes: string;
      apkDownloadUrl?: string | null;
      playStoreUrl?: string | null;
      apkChecksumSha256?: string | null;
      downloadSizeBytes?: number | null;
      minSupportedVersion: string;
      minSupportedVersionCode: number;
      isMandatory: boolean;
      rolloutPercentage: number;
    }): Promise<{ release: AppReleaseRecord }> {
      return apiRequest('/api/admin/app-releases', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    updateAppRelease(
      id: string,
      payload: Partial<AppReleaseRecord>
    ): Promise<{ release: AppReleaseRecord }> {
      return apiRequest(`/api/admin/app-releases/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    verifyAppRelease(id: string): Promise<{ release: AppReleaseRecord }> {
      return apiRequest(`/api/admin/app-releases/${encodeURIComponent(id)}/verify`, {
        method: 'POST',
      });
    },

    publishAppRelease(
      id: string,
      status: 'preview' | 'published'
    ): Promise<{ release: AppReleaseRecord }> {
      return apiRequest(`/api/admin/app-releases/${encodeURIComponent(id)}/publish`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
    },

    withdrawAppRelease(id: string): Promise<{ release: AppReleaseRecord }> {
      return apiRequest(`/api/admin/app-releases/${encodeURIComponent(id)}/withdraw`, {
        method: 'POST',
      });
    },

    rollbackAppRelease(
      id: string,
      targetReleaseId?: string | null
    ): Promise<{ release: AppReleaseRecord; restored: AppReleaseRecord | null }> {
      return apiRequest(`/api/admin/app-releases/${encodeURIComponent(id)}/rollback`, {
        method: 'POST',
        body: JSON.stringify({ targetReleaseId: targetReleaseId || undefined }),
      });
    },

    uploadAppReleaseApk(file: File): Promise<{
      apkDownloadUrl: string;
      apkChecksumSha256: string;
      downloadSizeBytes: number;
      storageProvider: string;
    }> {
      return apiRequest(
        `/api/admin/app-releases/upload-apk?filename=${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/vnd.android.package-archive' },
          body: file,
        }
      );
    },

    saveMobileMaintenance(payload: {
      enabled: boolean;
      message: string;
    }): Promise<{ maintenance: { enabled: boolean; message: string; updatedAt: string | null } }> {
      return apiRequest('/api/admin/app-releases/maintenance', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },

    getAppControl(): Promise<{ control: AppControlConfig }> {
      return apiRequest('/api/admin/app-control');
    },

    saveAppControl(control: AppControlConfig): Promise<{ control: AppControlConfig }> {
      return apiRequest('/api/admin/app-control', {
        method: 'PUT',
        body: JSON.stringify({ control }),
      });
    },

    getPushNotificationsCenter(): Promise<{
      campaigns: Array<{
        id: string;
        title: string;
        message: string;
        imageUrl?: string | null;
        category: string;
        targetSegment: string;
        status: string;
        scheduledFor?: string | null;
        sentAt?: string | null;
        targetedCount: number;
        deliveredCount: number;
        failedCount: number;
        createdAt: string;
      }>;
      totalActiveTokens: number;
      activeDeviceUsersCount: number;
      segmentCounts: Record<string, number>;
      usersPreview: Array<{
        id: string;
        fullName: string;
        email: string;
        ckcPlayerId: string | null;
        role: string;
        department: string | null;
        hasPushToken: boolean;
      }>;
      departments: string[];
    }> {
      return apiRequest('/api/admin/push-notifications');
    },

    previewPushAudience(payload: {
      targetSegment: string;
      targetParams?: Record<string, unknown>;
    }): Promise<{
      matchedCount: number;
      withPushDeviceCount: number;
      sampleRecipients: Array<{ id: string; fullName: string; email: string; ckcPlayerId: string | null }>;
    }> {
      return apiRequest('/api/admin/push-notifications/preview-audience', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    createPushCampaign(payload: {
      mode: 'send_now' | 'send_test' | 'schedule' | 'draft';
      title: string;
      message: string;
      imageUrl?: string;
      category: string;
      targetSegment: string;
      targetParams?: Record<string, unknown>;
      destinationScreen?: string;
      deepLink?: string;
      scheduledFor?: string;
    }): Promise<{
      ok: boolean;
      campaign: {
        id: string;
        targetedCount: number;
        deliveredCount: number;
        failedCount: number;
        status: string;
      };
    }> {
      return apiRequest('/api/admin/push-notifications', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    dispatchPushCampaign(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/push-notifications/${encodeURIComponent(id)}/send`, {
        method: 'POST',
      });
    },

    cancelPushCampaign(id: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/push-notifications/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      });
    },

    getArbiterCentre(
      tournamentId: string,
      categoryKey = 'open'
    ): Promise<{
      tournament: Record<string, unknown>;
      categories: Array<Record<string, unknown>>;
      rulesConfig: {
        tournamentId: string;
        pairingFormat: 'swiss' | 'round_robin' | 'knockout';
        totalRounds: number;
        tiebreakOrder: string[];
        byePoints: number;
        forfeitPoints: number;
        lateEntryAllowed: boolean;
        rulesLocked: boolean;
      };
      finalization: {
        isFinalized: boolean;
        certificatesUnlocked: boolean;
        finalizedAt?: string | null;
        finalizedBy?: string | null;
      };
      arbiters: Array<{
        id: string;
        staffEmail: string;
        staffName: string;
        arbiterRole: string;
        categoryKey?: string | null;
        boardFrom?: number | null;
        boardTo?: number | null;
      }>;
      rounds: Array<Record<string, unknown>>;
      pairings: Array<
        Record<string, unknown> & {
          tableId?: string | null;
          tableCode?: string | null;
          whitePresent?: boolean;
          blackPresent?: boolean;
          matchStatus?: string;
        }
      >;
      standings: import('../lib/tournamentEngine').PlayerStandingRow[];
      correctionLogs: Array<{
        id: string;
        previousResult?: string | null;
        newResult: string;
        reason: string;
        changedByEmail?: string | null;
        createdAt: string;
      }>;
      incidents: Array<Record<string, unknown>>;
      tables: Array<{
        id: string;
        tournamentId: string;
        tableNumber: number;
        tableCode: string;
        displayLabel: string;
        hallZone: string;
        boardCapacity: number;
        status: string;
        qrToken: string;
        qrPayload: string;
        isActive: boolean;
      }>;
      tableAssignments: Array<{
        id: string;
        roundId: string;
        pairingId: string;
        tableId: string;
        tableCode: string;
        whitePresent: boolean;
        blackPresent: boolean;
        matchStatus: string;
      }>;
      seatingVerifications: Array<{
        id: string;
        tableCode: string;
        sideVerified: string;
        issueReason?: string | null;
        verifiedByEmail?: string | null;
        createdAt: string;
      }>;
      participants: Array<Record<string, unknown>>;
      liveStats: {
        eligiblePlayers: number;
        checkedInPlayers: number;
        roundsGenerated: number;
        pendingResultsCurrentRound: number;
        completedResultsCurrentRound: number;
        tablesConfigured: number;
        tablesSeatedCurrentRound: number;
        bothPresentCount: number;
        flaggedIssuesCount: number;
      };
    }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/arbiter-centre?categoryKey=${encodeURIComponent(categoryKey)}`
      );
    },

    saveArbiterRulesConfig(
      tournamentId: string,
      payload: {
        pairingFormat: 'swiss' | 'round_robin' | 'knockout';
        totalRounds: number;
        lateEntryAllowed: boolean;
        overrideUnlock?: boolean;
        overrideReason?: string;
      }
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/rules-config`,
        { method: 'PUT', body: JSON.stringify(payload) }
      );
    },

    assignTournamentArbiter(
      tournamentId: string,
      payload: {
        staffEmail: string;
        staffName: string;
        arbiterRole: string;
        categoryKey?: string;
        boardFrom?: number;
        boardTo?: number;
      }
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/arbiters`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
    },

    removeTournamentArbiter(tournamentId: string, assignmentId: string): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/arbiters/${encodeURIComponent(assignmentId)}`,
        { method: 'DELETE' }
      );
    },

    runRoundLifecycle(
      tournamentId: string,
      payload: {
        roundId: string;
        action: 'start_round' | 'lock_pairings' | 'complete_round' | 'publish' | 'unpublish';
        forceComplete?: boolean;
        reason?: string;
      }
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/lifecycle`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
    },

    submitArbiterResult(
      tournamentId: string,
      payload: { pairingId: string; result: string; reason?: string; notes?: string }
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/correction`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
    },

    finaliseTournament(
      tournamentId: string,
      payload: { unlockCertificates?: boolean; notes?: string; force?: boolean }
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/finalise`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
    },

    generateTournamentTables(
      tournamentId: string,
      payload: { count: number; prefix?: string; hallZone?: string; startNumber?: number }
    ): Promise<{ ok: boolean; createdCount: number }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/tables/generate`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
    },

    updatePhysicalTable(
      tableId: string,
      payload: {
        status?: string;
        isActive?: boolean;
        regenerateQr?: boolean;
        displayLabel?: string;
        hallZone?: string;
      }
    ): Promise<{ ok: boolean }> {
      return apiRequest(`/api/admin/tables/${encodeURIComponent(tableId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    allocateRoundTables(
      tournamentId: string,
      roundId: string,
      notifyPlayers = true
    ): Promise<{ ok: boolean; assignedCount: number }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/allocate-tables`,
        { method: 'POST', body: JSON.stringify({ roundId, notifyPlayers }) }
      );
    },

    assignPairingTable(
      tournamentId: string,
      pairingId: string,
      tableId: string
    ): Promise<{ ok: boolean }> {
      return apiRequest(
        `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/assign-table`,
        { method: 'POST', body: JSON.stringify({ pairingId, tableId }) }
      );
    },
  },

  playerApi: {
    attemptAcademyPuzzle(puzzleId: string, move: string): Promise<{ solved: boolean; pointsEarned: number }> {
      return apiRequest(`/api/player/academy/puzzles/${encodeURIComponent(puzzleId)}/attempt`, { method: 'POST', body: JSON.stringify({ move }) });
    },

    submitAcademyQuiz(quizId: string, enrollmentId: string, answers: number[]): Promise<{ attempt: AcademyQuizAttemptRecord; scorePct: number; passed: boolean }> {
      return apiRequest(`/api/player/academy/quizzes/${encodeURIComponent(quizId)}/submit`, { method: 'POST', body: JSON.stringify({ enrollmentId, answers }) });
    },

    submitCourseReview(payload: { courseId: string; rating: number; reviewText: string }): Promise<{ review: AcademyReviewRecord }> {
      return apiRequest('/api/player/academy/reviews', { method: 'POST', body: JSON.stringify(payload) });
    },

    verifyAcademyCertificate(code: string): Promise<{ valid: boolean; revoked?: boolean; certificate?: AcademyCertificateRecord; message?: string }> {
      return apiRequest(`/api/academy/certificates/verify/${encodeURIComponent(code)}`);
    },
    enrollAcademyBatch(payload: { batchId: string; courseId: string }): Promise<{ enrollment: AcademyEnrollmentRecord }> {
      return apiRequest('/api/academy/enroll', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    completeAcademyLesson(lessonId: string, enrollmentId: string): Promise<{ ok: boolean }> {
      return apiRequest(`/api/player/academy/lessons/${encodeURIComponent(lessonId)}/complete`, {
        method: 'POST',
        body: JSON.stringify({ enrollmentId }),
      });
    },

    submitAcademyAssignment(assignmentId: string, payload: { enrollmentId: string; submissionText: string; pgnText?: string }): Promise<{ submission: AcademySubmissionRecord }> {
      return apiRequest(`/api/player/academy/assignments/${encodeURIComponent(assignmentId)}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getPortal(): Promise<PlayerPortalResponse> {
      return apiRequest('/api/player/portal');
    },

    updateProfile(payload: {
      phone?: string;
      district?: string;
      state?: string;
      address?: string;
      playerPhotoDataUrl?: string;
    }): Promise<{ profile: PlayerProfile }> {
      return apiRequest('/api/player/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },

    changePassword(payload: {
      currentPassword: string;
      newPassword: string;
    }): Promise<{ ok: boolean }> {
      return apiRequest('/api/player/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  },
};
