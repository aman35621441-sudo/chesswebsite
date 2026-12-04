import type {
  PaymentGatewayId,
  RegistrationDraftStep,
  TournamentRegistrationDraft,
} from '../types/ckc';

const DRAFT_PREFIX = 'ckc_reg_draft_v1';
const ACTIVE_MODAL_KEY = 'ckc_reg_active_modal_v1';
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export function getDraftOwnerScope(userId?: string | null): string {
  const clean = String(userId ?? '').trim();
  return clean ? `user:${clean}` : 'guest';
}

function getDraftStorageKey(ownerScope: string, tournamentId: string): string {
  return `${DRAFT_PREFIX}:${ownerScope}:${tournamentId}`;
}

export function sanitizeSafeDraft(
  input: Omit<Partial<TournamentRegistrationDraft>, 'step'> & {
    tournamentId: string;
    preferredPaymentGateway?: PaymentGatewayId;
    step?: RegistrationDraftStep | number;
  },
  ownerScope: string
): TournamentRegistrationDraft {
  const nowMs = Date.now();
  const rawGw = input.preferredGateway ?? input.preferredPaymentGateway;
  const validGateway: PaymentGatewayId =
    rawGw === 'offline' ||
    rawGw === 'cashfree' ||
    rawGw === 'phonepe' ||
    rawGw === 'payu' ||
    rawGw === 'razorpay'
      ? rawGw
      : 'offline';
  const validStep: RegistrationDraftStep =
    input.step === 'category' || input.step === 1
      ? 'category'
      : input.step === 'payment' || input.step === 2
        ? 'payment'
        : 'details';

  return {
    ownerScope,
    tournamentId: String(input.tournamentId).slice(0, 80),
    categoryId: String(input.categoryId || 'open').slice(0, 64),
    step: validStep,
    playerName: String(input.playerName ?? '').slice(0, 120),
    email: String(input.email ?? '').slice(0, 160),
    phone: String(input.phone ?? '').slice(0, 40),
    city: String(input.city ?? '').slice(0, 80),
    preferredGateway: validGateway,
    couponCode: String(input.couponCode ?? '').slice(0, 40),
    updatedAtMs: Number(input.updatedAtMs) || nowMs,
    expiresAtMs: Number(input.expiresAtMs) || nowMs + DRAFT_TTL_MS,
  };
}

export function hasDraftContent(draft: TournamentRegistrationDraft | null | undefined): boolean {
  if (!draft) return false;
  return Boolean(
    String(draft.playerName ?? '').trim() ||
      String(draft.email ?? '').trim() ||
      String(draft.phone ?? '').trim() ||
      String(draft.city ?? '').trim() ||
      String(draft.couponCode ?? '').trim() ||
      (draft.step && draft.step !== 'category')
  );
}

export function readLocalRegistrationDraft(
  ownerScope: string,
  tournamentId: string
): TournamentRegistrationDraft | null {
  if (typeof window === 'undefined' || !tournamentId) return null;
  const key = getDraftStorageKey(ownerScope, tournamentId);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TournamentRegistrationDraft>;
    if (
      !parsed ||
      parsed.ownerScope !== ownerScope ||
      parsed.tournamentId !== tournamentId
    ) {
      return null;
    }
    const expiresAtMs = Number(parsed.expiresAtMs ?? 0);
    if (!Number.isFinite(expiresAtMs) || Date.now() >= expiresAtMs) {
      window.localStorage.removeItem(key);
      return null;
    }
    return sanitizeSafeDraft(
      { ...parsed, tournamentId },
      ownerScope
    );
  } catch {
    return null;
  }
}

export function writeLocalRegistrationDraft(
  ownerScope: string,
  draftInput: Partial<TournamentRegistrationDraft> & { tournamentId: string }
): TournamentRegistrationDraft | null {
  if (typeof window === 'undefined' || !draftInput.tournamentId) return null;
  const safe = sanitizeSafeDraft(
    {
      ...draftInput,
      updatedAtMs: Date.now(),
      expiresAtMs: Date.now() + DRAFT_TTL_MS,
    },
    ownerScope
  );
  try {
    window.localStorage.setItem(
      getDraftStorageKey(ownerScope, safe.tournamentId),
      JSON.stringify(safe)
    );
  } catch {
    // Ignore storage quota errors
  }
  return safe;
}

export function clearLocalRegistrationDraft(ownerScope: string, tournamentId: string): void {
  if (typeof window === 'undefined' || !tournamentId) return;
  try {
    window.localStorage.removeItem(getDraftStorageKey(ownerScope, tournamentId));
  } catch {
    // Ignore storage errors
  }
}

export interface ActiveRegistrationModalMarker {
  ownerScope: string;
  tournamentId: string;
  categoryId: string;
  expiresAtMs: number;
}

export function readActiveRegistrationModal(
  ownerScope: string
): ActiveRegistrationModalMarker | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_MODAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveRegistrationModalMarker>;
    if (
      !parsed ||
      parsed.ownerScope !== ownerScope ||
      !parsed.tournamentId ||
      !Number.isFinite(parsed.expiresAtMs) ||
      Date.now() >= Number(parsed.expiresAtMs)
    ) {
      if (parsed && Number(parsed.expiresAtMs) <= Date.now()) {
        window.localStorage.removeItem(ACTIVE_MODAL_KEY);
      }
      return null;
    }
    return {
      ownerScope: parsed.ownerScope,
      tournamentId: String(parsed.tournamentId),
      categoryId: String(parsed.categoryId || 'open'),
      expiresAtMs: Number(parsed.expiresAtMs),
    };
  } catch {
    return null;
  }
}

export function writeActiveRegistrationModal(
  ownerScope: string,
  tournamentId: string,
  categoryId: string
): void {
  if (typeof window === 'undefined' || !tournamentId) return;
  try {
    const marker: ActiveRegistrationModalMarker = {
      ownerScope,
      tournamentId,
      categoryId,
      expiresAtMs: Date.now() + DRAFT_TTL_MS,
    };
    window.localStorage.setItem(ACTIVE_MODAL_KEY, JSON.stringify(marker));
  } catch {
    // Ignore storage errors
  }
}

export function clearActiveRegistrationModal(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_MODAL_KEY);
  } catch {
    // Ignore storage errors
  }
}
