import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lock,
  Trophy,
  X,
} from 'lucide-react';
import {
  CLUB_INFO,
  MIND_MASTERS_SEASON_2,
  SUPPORTED_PAYMENT_GATEWAYS,
} from '../data/clubData';
import { ckcService } from '../services/ckcService';
import {
  AuthSession,
  PaymentGatewayId,
  TournamentCategory,
  TournamentDetails,
  TournamentInterestDraft,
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
  const [playerName, setPlayerName] = useState(session?.user.fullName ?? '');
  const [email, setEmail] = useState(session?.user.email ?? '');
  const [phone, setPhone] = useState(session?.user.phone ?? '');
  const [city, setCity] = useState(session?.user.city ?? '');
  const [preferredGateway, setPreferredGateway] =
    useState<PaymentGatewayId>('razorpay');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMessage, setCouponMessage] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [savedDraft, setSavedDraft] = useState<TournamentInterestDraft | null>(
    null
  );

  useEffect(() => {
    setCategoryId(initialCategoryId);
    setSavedDraft(null);
    setError('');
    setCouponCode('');
    setCouponDiscount(0);
    setCouponMessage('');
  }, [initialCategoryId, isOpen]);

  useEffect(() => {
    if (session) {
      setPlayerName((prev) => prev || session.user.fullName);
      setEmail((prev) => prev || session.user.email);
      setCity((prev) => prev || session.user.city || '');
      setPhone((prev) => prev || session.user.phone || '');
    }
  }, [session]);

  if (!isOpen) return null;

  const selectedCategory: TournamentCategory =
    tournament.categories.find((c) => c.id === categoryId) ??
    tournament.categories[0] ??
    MIND_MASTERS_SEASON_2.categories[3];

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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-reg-title"
    >
      <div className="liquid-glass-modal relative my-8 w-full max-w-lg rounded-3xl p-6 text-white shadow-2xl">
        <button
          type="button"
          onClick={onClose}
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
            <div className="liquid-glass-subtle flex items-start gap-3 rounded-xl border-white/25 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white" />
              <div className="text-xs leading-relaxed text-zinc-200">
                <p className="font-semibold text-white">
                  Registration Recorded on Server (Pending Payment)
                </p>
                <p className="mt-1">
                  {savedDraft.gatewayMessage ??
                    'Your registration order has been saved in the CKC database.'}
                </p>
              </div>
            </div>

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
                <span className="font-mono-id font-semibold text-white">
                  {savedDraft.paymentState}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={buildInterestMailto(savedDraft)}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
              >
                Email Reference to CKC
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/25 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-white hover:border-white/50 hover:bg-white/15"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div className="liquid-glass-subtle flex items-start gap-2.5 rounded-xl p-3 text-xs leading-relaxed text-zinc-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-white" />
              <span>
                The server enforces the authoritative category fee (₹300 youth / ₹400
                Open) and creates a traceable order reference. Live checkout activates
                when merchant gateway keys are configured.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-200">
                Select Category
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {tournament.categories.map((cat) => {
                  const active = cat.id === selectedCategory.id;
                  const closed = cat.registrationOpen === false;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={closed}
                      onClick={() => setCategoryId(cat.id)}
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Player Full Name *
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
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
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@example.com"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Phone / WhatsApp *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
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
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-200">
                Preferred Server-Verified Payment Gateway
              </label>
              <select
                value={preferredGateway}
                onChange={(e) =>
                  setPreferredGateway(e.target.value as PaymentGatewayId)
                }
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
                    setCouponCode(e.target.value.toUpperCase());
                    setCouponDiscount(0);
                    setCouponMessage('');
                  }}
                  placeholder="Enter coupon code"
                  className="liquid-glass-input flex-1 rounded-xl px-3 py-2 font-mono-id text-xs uppercase"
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
                  className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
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
