import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  RotateCcw,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  CLUB_INFO,
  MIND_MASTERS_SEASON_2,
  SUPPORTED_PAYMENT_GATEWAYS,
} from '../data/clubData';
import {
  clearActiveRegistrationModal,
  clearLocalRegistrationDraft,
  getDraftOwnerScope,
  hasDraftContent,
  readLocalRegistrationDraft,
  sanitizeSafeDraft,
  writeActiveRegistrationModal,
  writeLocalRegistrationDraft,
} from '../lib/registrationDraftStorage';
import { ckcService } from '../services/ckcService';
import {
  AuthSession,
  PaymentGatewayId,
  RegistrationDraftStep,
  TournamentCategory,
  TournamentDetails,
  TournamentInterestDraft,
  TournamentRegistrationDraft,
} from '../types/ckc';

interface TournamentRegisterModalProps {
  isOpen: boolean;
  initialCategoryId: string;
  tournament?: TournamentDetails;
  session: AuthSession | null;
  onClose: () => void;
}

export const TournamentRegisterModal: React.FC<TournamentRegisterModalProps> = ({
  isOpen,
  initialCategoryId,
  tournament = MIND_MASTERS_SEASON_2,
  session,
  onClose,
}) => {
  const [categoryId, setCategoryId] = useState<string>(initialCategoryId);
  const [step, setStep] = useState<RegistrationDraftStep>('category');
  const [playerName, setPlayerName] = useState(session?.user.fullName ?? '');
  const [email, setEmail] = useState(session?.user.email ?? '');
  const [phone, setPhone] = useState(session?.user.phone ?? '');
  const [city, setCity] = useState(session?.user.city ?? '');
  const [preferredGateway, setPreferredGateway] =
    useState<PaymentGatewayId>('razorpay');
  const [payingOnline, setPayingOnline] = useState(false);
  const [paymentSuccessMsg, setPaymentSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [savedDraft, setSavedDraft] = useState<TournamentInterestDraft | null>(
    null
  );
  const [pendingResumeDraft, setPendingResumeDraft] =
    useState<TournamentRegistrationDraft | null>(null);
  const [resumedBannerText, setResumedBannerText] = useState('');

  const ownerScope = getDraftOwnerScope(session?.user.id);
  const hasDirtyEditsRef = useRef(false);
  const loadedScopeKeyRef = useRef<string>('');
  const detailsSectionRef = useRef<HTMLDivElement | null>(null);
  const paymentSectionRef = useRef<HTMLDivElement | null>(null);
  const latestStateRef = useRef({
    tournamentId: tournament.id,
    categoryId: initialCategoryId,
    step: 'category' as RegistrationDraftStep,
    playerName: session?.user.fullName ?? '',
    email: session?.user.email ?? '',
    phone: session?.user.phone ?? '',
    city: session?.user.city ?? '',
    preferredGateway: 'razorpay' as PaymentGatewayId,
    couponCode: '',
    saved: false,
  });

  latestStateRef.current = {
    tournamentId: tournament.id,
    categoryId,
    step,
    playerName,
    email,
    phone,
    city,
    preferredGateway,
    couponCode,
    saved: Boolean(savedDraft),
  };

  // Reset only when modal opens for a different tournament/user scope; preserve active edits on refetches
  useEffect(() => {
    if (!isOpen) {
      loadedScopeKeyRef.current = '';
      hasDirtyEditsRef.current = false;
      return;
    }
    const scopeKey = `${ownerScope}:${tournament.id}`;
    if (loadedScopeKeyRef.current === scopeKey) {
      return;
    }
    loadedScopeKeyRef.current = scopeKey;
    hasDirtyEditsRef.current = false;
    setCategoryId(initialCategoryId);
    setStep('category');
    setSavedDraft(null);
    setError('');
    setCouponCode('');
    setCouponDiscount(0);
    setCouponMessage('');
    setResumedBannerText('');
    setPlayerName(session?.user.fullName ?? '');
    setEmail(session?.user.email ?? '');
    setPhone(session?.user.phone ?? '');
    setCity(session?.user.city ?? '');
    writeActiveRegistrationModal(ownerScope, tournament.id, initialCategoryId);

    let cancelled = false;
    const localDraft = readLocalRegistrationDraft(ownerScope, tournament.id);
    if (hasDraftContent(localDraft)) {
      setPendingResumeDraft(localDraft);
    } else {
      setPendingResumeDraft(null);
    }

    if (session?.user.id) {
      void ckcService
        .getRegistrationDraft(tournament.id)
        .then((remoteDraftRaw) => {
          if (cancelled || hasDirtyEditsRef.current) return;
          const remoteDraft = remoteDraftRaw
            ? sanitizeSafeDraft(
                { ...remoteDraftRaw, tournamentId: tournament.id },
                ownerScope
              )
            : null;
          const best =
            remoteDraft &&
            hasDraftContent(remoteDraft) &&
            (!localDraft || remoteDraft.updatedAtMs >= localDraft.updatedAtMs)
              ? remoteDraft
              : localDraft;
          if (hasDraftContent(best)) {
            setPendingResumeDraft(best);
          }
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, ownerScope, tournament.id, initialCategoryId, session?.user.id]);

  // Hydrate empty profile defaults when auth finishes without overwriting active user edits
  useEffect(() => {
    if (!session || hasDirtyEditsRef.current) return;
    setPlayerName((prev) => prev || session.user.fullName);
    setEmail((prev) => prev || session.user.email);
    setCity((prev) => prev || session.user.city || '');
    setPhone((prev) => prev || session.user.phone || '');
  }, [session]);

  const flushDraft = useCallback(
    (keepalive = false) => {
      if (!isOpen || latestStateRef.current.saved || !hasDirtyEditsRef.current) return;
      const snapshot = latestStateRef.current;
      const savedLocal = writeLocalRegistrationDraft(ownerScope, {
        tournamentId: snapshot.tournamentId,
        categoryId: snapshot.categoryId,
        step: snapshot.step,
        playerName: snapshot.playerName,
        email: snapshot.email,
        phone: snapshot.phone,
        city: snapshot.city,
        preferredGateway: snapshot.preferredGateway,
        couponCode: snapshot.couponCode,
      });
      writeActiveRegistrationModal(ownerScope, snapshot.tournamentId, snapshot.categoryId);
      if (session?.user.id && savedLocal) {
        void ckcService.saveRegistrationDraft(snapshot.tournamentId, savedLocal, keepalive);
      }
    },
    [isOpen, ownerScope, session?.user.id]
  );

  // Debounced autosave while user edits
  useEffect(() => {
    if (!isOpen || savedDraft || !hasDirtyEditsRef.current) return;
    const timer = window.setTimeout(() => {
      flushDraft(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    savedDraft,
    categoryId,
    step,
    playerName,
    email,
    phone,
    city,
    preferredGateway,
    couponCode,
    flushDraft,
  ]);

  // Flush pending safe changes immediately when Android Chrome / browser hides or unloads the page
  useEffect(() => {
    if (!isOpen) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushDraft(true);
      }
    };
    const handlePageHide = () => {
      flushDraft(true);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [isOpen, flushDraft]);

  const handleResumeDraft = () => {
    if (!pendingResumeDraft) return;
    hasDirtyEditsRef.current = true;
    setCategoryId(pendingResumeDraft.categoryId || initialCategoryId);
    setStep(pendingResumeDraft.step || 'details');
    setPlayerName(pendingResumeDraft.playerName || session?.user.fullName || '');
    setEmail(pendingResumeDraft.email || session?.user.email || '');
    setPhone(pendingResumeDraft.phone || session?.user.phone || '');
    setCity(pendingResumeDraft.city || session?.user.city || '');
    setPreferredGateway(pendingResumeDraft.preferredGateway || 'offline');
    setCouponCode(pendingResumeDraft.couponCode || '');
    setCouponDiscount(0);
    setCouponMessage('');
    setError('');
    setResumedBannerText(
      `Resumed saved draft (${pendingResumeDraft.step === 'payment' ? 'Payment & Coupon' : pendingResumeDraft.step === 'details' ? 'Player Details' : 'Category'} step). Review and submit when ready.`
    );
    setPendingResumeDraft(null);
    window.setTimeout(() => {
      if (pendingResumeDraft.step === 'payment') {
        paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (pendingResumeDraft.step === 'details') {
        detailsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const handleDiscardDraft = () => {
    clearLocalRegistrationDraft(ownerScope, tournament.id);
    if (session?.user.id) {
      void ckcService.deleteRegistrationDraft(tournament.id);
    }
    hasDirtyEditsRef.current = false;
    setPendingResumeDraft(null);
    setResumedBannerText('');
    setCategoryId(initialCategoryId);
    setStep('category');
    setPlayerName(session?.user.fullName ?? '');
    setEmail(session?.user.email ?? '');
    setPhone(session?.user.phone ?? '');
    setCity(session?.user.city ?? '');
    setPreferredGateway('offline');
    setCouponCode('');
    setCouponDiscount(0);
    setCouponMessage('');
    setError('');
  };

  const handleCloseModal = () => {
    if (!savedDraft && hasDirtyEditsRef.current) {
      flushDraft(true);
    }
    clearActiveRegistrationModal();
    onClose();
  };

  if (!isOpen) return null;

  const selectedCategory: TournamentCategory =
    tournament.categories.find((c) => c.id === categoryId) ??
    tournament.categories[0] ??
    MIND_MASTERS_SEASON_2.categories[3];

  const launchRazorpayCheckout = async (draft: TournamentInterestDraft) => {
    setError('');
    setPaymentSuccessMsg('');
    setPayingOnline(true);
    try {
      const amountPaise = Math.max(100, Math.round(draft.entryFeeInr * 100));
      const order = await ckcService.createRazorpayOrder({
        amount: amountPaise,
        currency: 'INR',
        receipt: draft.id,
      });
      const Rzp = (
        window as unknown as {
          Razorpay?: new (opts: Record<string, unknown>) => {
            on: (e: string, cb: (res: { error?: { description?: string } }) => void) => void;
            open: () => void;
          };
        }
      ).Razorpay;
      if (!Rzp) {
        throw new Error('Razorpay Checkout script failed to load. Please refresh and try again.');
      }
      const rzp = new Rzp({
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: 'Chess Knight Club (Ankit — Finance)',
        description: `${tournament.title} — ${draft.categoryName}`,
        order_id: order.order_id,
        prefill: {
          name: draft.playerName,
          email: draft.email,
          contact: draft.phone,
        },
        theme: { color: '#6D4AFF' },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await ckcService.verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              registrationId: draft.id,
            });
            setSavedDraft((prev) =>
              prev ? { ...prev, paymentState: 'paid_verified' } : prev
            );
            setError('');
            setPaymentSuccessMsg(
              `Payment successful & registration confirmed! Receipt emailed to ${draft.email}.`
            );
          } catch (vErr) {
            setError(
              vErr instanceof Error
                ? `${vErr.message} Payment not successful. Please retry payment.`
                : 'Payment not successful. Please retry payment.'
            );
          }
        },
        modal: {
          ondismiss: () => {
            setError('Payment not successful. You exited Razorpay without completing payment — please retry payment.');
          },
        },
      });
      rzp.on('payment.failed', (failRes) => {
        const reason = failRes?.error?.description;
        setError(
          reason
            ? `Payment not successful (${reason}). Please retry payment.`
            : 'Payment not successful. Please retry payment.'
        );
      });
      rzp.open();
    } catch (payErr) {
      setError(payErr instanceof Error ? payErr.message : 'Unable to initiate Razorpay payment.');
    } finally {
      setPayingOnline(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (playerName.trim().length < 2) {
      setError('Please enter the player full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid contact email address.');
      return;
    }
    if (phone.trim().length < 7) {
      setError('Please enter a valid contact phone number.');
      return;
    }

    setError('');
    setPaymentSuccessMsg('');
    setSubmitting(true);
    try {
      const registration = await ckcService.createTournamentRegistration({
        tournamentId: tournament.id,
        categoryId: selectedCategory.id,
        playerName: playerName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim() || 'India',
        ckcPlayerIdInput: session?.user.ckcPlayerId,
        preferredPaymentGateway: preferredGateway,
        couponCode: couponDiscount > 0 ? couponCode.trim().toUpperCase() : undefined,
      });
      setSavedDraft(registration);
      clearLocalRegistrationDraft(ownerScope, tournament.id);
      clearActiveRegistrationModal();
      setPendingResumeDraft(null);
      setResumedBannerText('');
      if (session?.user.id) {
        void ckcService.deleteRegistrationDraft(tournament.id);
      }
      if (
        registration.preferredPaymentGateway === 'razorpay' &&
        !registration.isOfflinePayment &&
        registration.entryFeeInr > 0
      ) {
        setSubmitting(false);
        await launchRazorpayCheckout(registration);
        return;
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit registration to CKC backend.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const buildInterestMailto = (draft: TournamentInterestDraft) => {
    const subject = encodeURIComponent(
      `[Mind Masters S2 Registration] ${draft.categoryName} — ${draft.playerName}`
    );
    const body = encodeURIComponent(
      [
        `Registration ID: ${draft.id}`,
        `Order Reference: ${draft.orderId ?? 'N/A'}`,
        `Tournament: ${MIND_MASTERS_SEASON_2.title} (${MIND_MASTERS_SEASON_2.seasonLabel})`,
        `Category: ${draft.categoryName} (Entry Fee: ₹${draft.entryFeeInr})`,
        `Player Name: ${draft.playerName}`,
        draft.ckcPlayerId ? `CKC Player ID: ${draft.ckcPlayerId}` : null,
        `Email: ${draft.email}`,
        `Phone: ${draft.phone}`,
        `City: ${draft.city}`,
        `Preferred Gateway: ${draft.preferredPaymentGateway}`,
      ]
        .filter(Boolean)
        .join('\n')
    );
    return `mailto:${CLUB_INFO.emails.general}?subject=${subject}&body=${body}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/70 p-3 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-reg-title"
    >
      <div className="liquid-glass-modal relative my-3 sm:my-6 w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-white shadow-2xl">
        <button
          type="button"
          onClick={handleCloseModal}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          aria-label="Close registration modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
          <Trophy className="h-4 w-4 text-white" />
          <span>
            {tournament.title}
            {tournament.seasonLabel ? ` • ${tournament.seasonLabel}` : ''} (
            {tournament.startDateLabel})
          </span>
        </div>
        <h3
          id="tournament-reg-title"
          className="mt-1 font-display text-2xl font-bold text-white"
        >
          Tournament Registration
        </h3>

        {savedDraft ? (
          <div className="mt-5 space-y-4">
            {savedDraft.paymentState === 'paid_verified' ? (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div className="text-xs leading-relaxed text-emerald-100">
                  <p className="font-bold text-white">
                    Payment Successful &amp; Registration Confirmed!
                  </p>
                  <p className="mt-1">
                    {paymentSuccessMsg ||
                      `Your registration in ${savedDraft.categoryName} is confirmed and your receipt has been sent to ${savedDraft.email}.`}
                  </p>
                </div>
              </div>
            ) : savedDraft.isOfflinePayment ? (
              <div className="liquid-glass-subtle flex items-start gap-3 rounded-xl border-white/25 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white" />
                <div className="text-xs leading-relaxed text-zinc-200">
                  <p className="font-semibold text-white">
                    Registration Recorded — Offline Payment / Pending Verification
                  </p>
                  <p className="mt-1">
                    {savedDraft.gatewayMessage ??
                      'Your registration has been saved. Please settle the entry fee at the venue or via CKC staff.'}
                  </p>
                </div>
              </div>
            ) : error ? (
              <div className="flex items-start gap-3 rounded-xl border border-rose-400/45 bg-rose-500/15 p-4">
                <X className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <div className="text-xs leading-relaxed text-rose-100">
                  <p className="font-bold text-white">Payment Not Successful</p>
                  <p className="mt-1">{error}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-500/15 p-4">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                <div className="text-xs leading-relaxed text-amber-100">
                  <p className="font-bold text-white">Awaiting Razorpay Payment</p>
                  <p className="mt-1">
                    Complete your ₹{savedDraft.entryFeeInr} payment via Razorpay (Ankit — CKC Finance) to confirm your seat and receive your receipt by email.
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-white/15 bg-black/45 p-4 text-xs text-zinc-200">
              <p>
                <strong className="text-white">Registration ID:</strong>{' '}
                <span className="font-mono-id">{savedDraft.id}</span>
              </p>
              {savedDraft.orderId && (
                <p className="mt-1">
                  <strong className="text-white">Server Order ID:</strong>{' '}
                  <span className="font-mono-id">{savedDraft.orderId}</span>
                </p>
              )}
              <p className="mt-1">
                <strong className="text-white">Category:</strong>{' '}
                {savedDraft.categoryName} (₹{savedDraft.entryFeeInr})
              </p>
              <p className="mt-1">
                <strong className="text-white">Player:</strong>{' '}
                {savedDraft.playerName} ({savedDraft.city})
              </p>
              <p className="mt-1">
                <strong className="text-white">Payment Status:</strong>{' '}
                <span
                  className={`font-mono-id font-semibold ${
                    savedDraft.paymentState === 'paid_verified'
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }`}
                >
                  {savedDraft.paymentState === 'paid_verified'
                    ? 'PAID & CONFIRMED'
                    : savedDraft.paymentState}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {savedDraft.paymentState !== 'paid_verified' && savedDraft.entryFeeInr > 0 && (
                <button
                  type="button"
                  disabled={payingOnline}
                  onClick={() => void launchRazorpayCheckout(savedDraft)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6D4AFF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#5B35F5] disabled:opacity-60"
                >
                  {payingOnline
                    ? 'Opening Razorpay...'
                    : error
                      ? `Retry Payment (₹${savedDraft.entryFeeInr})`
                      : `Pay ₹${savedDraft.entryFeeInr} with Razorpay`}
                </button>
              )}
              <a
                href={buildInterestMailto(savedDraft)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
              >
                Email Reference to CKC
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-full border border-white/25 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-white hover:border-white/50 hover:bg-white/15"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {pendingResumeDraft && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs">
                <p className="font-semibold text-amber-200">
                  Saved registration draft found ({String(pendingResumeDraft.categoryId || 'open').toUpperCase()} •{' '}
                  {pendingResumeDraft.step === 'payment'
                    ? 'Payment step'
                    : pendingResumeDraft.step === 'details'
                      ? 'Details step'
                      : 'Category step'})
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-300">
                  {pendingResumeDraft.playerName
                    ? `Player: ${pendingResumeDraft.playerName} • `
                    : ''}
                  Saved {new Date(pendingResumeDraft.updatedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Restoring never submits or starts payment.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleResumeDraft}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-bold text-black hover:bg-zinc-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Resume registration
                  </button>
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    Discard draft
                  </button>
                </div>
              </div>
            )}

            {resumedBannerText && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                {resumedBannerText}
              </div>
            )}

            <div className="liquid-glass-subtle flex items-start gap-2.5 rounded-xl p-3 text-xs leading-relaxed text-zinc-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-white" />
              <span>
                The server enforces the authoritative category fee and creates a traceable
                registration reference. When online gateways are inactive, select{' '}
                <strong>Pay Offline / At Venue</strong> to confirm your entry and settle fee via
                Cash, UPI, or Bank Transfer with CKC staff verification.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-200">
                Select Category
              </label>
              <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {tournament.categories.map((cat) => {
                  const active = cat.id === selectedCategory.id;
                  const closed = cat.registrationOpen === false;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={closed}
                      onClick={() => {
                        hasDirtyEditsRef.current = true;
                        setCategoryId(cat.id);
                        setStep('category');
                      }}
                      className={`rounded-xl border p-2.5 text-left text-xs transition-all disabled:opacity-45 ${
                        active
                          ? 'border-white/60 bg-white/15 text-white'
                          : 'border-white/15 bg-white/[0.04] text-zinc-300 hover:border-white/35'
                      }`}
                    >
                      <span className="block font-bold text-white">{cat.name}</span>
                      <span className="font-mono-id text-[11px] text-zinc-300">
                        Fee: ₹{cat.entryFeeInr} • {cat.dayLabel.split('•')[0]}
                        {closed ? ' (Closed)' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div ref={detailsSectionRef} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Player Full Name *
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => {
                    hasDirtyEditsRef.current = true;
                    setStep('details');
                    setPlayerName(e.target.value);
                  }}
                  placeholder="Full name"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Email *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    hasDirtyEditsRef.current = true;
                    setStep('details');
                    setEmail(e.target.value);
                  }}
                  placeholder="player@example.com"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Phone / WhatsApp *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    hasDirtyEditsRef.current = true;
                    setStep('details');
                    setPhone(e.target.value);
                  }}
                  placeholder="+91 98XXXXXXXX"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => {
                    hasDirtyEditsRef.current = true;
                    setStep('details');
                    setCity(e.target.value);
                  }}
                  placeholder="City"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div ref={paymentSectionRef}>
                <label className="block text-xs font-semibold text-zinc-200">
                  Payment Method / Gateway Preference
                </label>
                <select
                  value={preferredGateway}
                  onChange={(e) => {
                    hasDirtyEditsRef.current = true;
                    setStep('payment');
                    setPreferredGateway(e.target.value as PaymentGatewayId);
                  }}
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                >
                  {SUPPORTED_PAYMENT_GATEWAYS.map((gw) => (
                    <option
                      key={gw.id}
                      value={gw.id}
                      className="bg-zinc-950 text-white"
                    >
                      {gw.name} — {gw.note}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Promo / Discount Coupon (Optional)
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => {
                      hasDirtyEditsRef.current = true;
                      setStep('payment');
                      setCouponCode(e.target.value.toUpperCase());
                      setCouponDiscount(0);
                      setCouponMessage('');
                    }}
                    placeholder="Enter coupon code"
                    className="liquid-glass-input min-w-0 flex-1 rounded-xl px-3 py-2 font-mono-id text-xs uppercase"
                  />
                  <button
                    type="button"
                    disabled={applyingCoupon || !couponCode.trim()}
                    onClick={async () => {
                      setApplyingCoupon(true);
                      setCouponMessage('');
                      try {
                        const res = await ckcService.validateTournamentCoupon({
                          code: couponCode.trim(),
                          tournamentId: tournament.id,
                          entryFeeInr: selectedCategory.entryFeeInr,
                        });
                        setCouponDiscount(res.discountInr);
                        setCouponMessage(
                          `Applied! Saved ₹${res.discountInr} • Final Fee: ₹${res.finalFeeInr}`
                        );
                      } catch (err) {
                        setCouponDiscount(0);
                        setCouponMessage(
                          err instanceof Error ? err.message : 'Invalid coupon code.'
                        );
                      } finally {
                        setApplyingCoupon(false);
                      }
                    }}
                    className="shrink-0 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                  >
                    {applyingCoupon ? '...' : 'Apply'}
                  </button>
                </div>
                {couponMessage && (
                  <p
                    className={`mt-1 text-[11px] ${
                      couponDiscount > 0 ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {couponMessage}
                  </p>
                )}
              </div>
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-white py-3 text-xs font-bold uppercase tracking-wider text-black hover:bg-zinc-200 disabled:opacity-60"
            >
              {submitting
                ? 'Creating Server Registration...'
                : `Submit Registration Order (₹${Math.max(
                    0,
                    selectedCategory.entryFeeInr - couponDiscount
                  )})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
