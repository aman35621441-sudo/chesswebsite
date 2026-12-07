import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CreditCard,
  Globe,
  Lock,
  RefreshCw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { useAuth } from '../../contexts/AuthContext';
import type { AppControlConfig } from '../../types/ckc';

interface AdminAppControlViewProps {
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

const DEFAULT_CONTROL: AppControlConfig = {
  heroBadge: 'Guest Preview Mode',
  heroTitle: 'Competitive Over-The-Board Chess, Engineered Cleanly',
  heroSubtitle:
    'Explore upcoming tournaments, official club rankings, and verify CKC IDs or certificates without signing in.',
  tagline: 'THINK. COMPETE. CONQUER.',
  announcementBannerEnabled: false,
  announcementBannerText: '',
  announcementBannerTone: 'gold',
  allowGuestMode: true,
  allowNewRegistrations: true,
  allowTournamentRegistration: true,
  enableAcademy: true,
  enableLivePairings: true,
  enableDigitalWallet: true,
  enableLichessTools: true,
  enableStaffWorkspace: true,
  enableQrCheckInScanner: true,
  enableBlogAndArticles: true,
  allowCoupons: true,
  requireBiometricForStaff: false,
  readOnlyMode: false,
  readOnlyMessage: 'Mobile submissions are temporarily paused for tournament sync.',
  defaultThemeMode: 'system',
  allowPaymentGateways: {
    razorpay: true,
    cashfree: true,
    phonepe: true,
    payu: true,
  },
  supportEmail: 'business@chessknightclub.in',
  supportPhone: '',
  whatsappInviteUrl: '',
  instagramHandle: '@chessknightclub',
  officialWebsiteUrl: 'https://www.chessknightclub.in',
  updatedAt: null,
  updatedBy: null,
};

type BooleanControlKey = {
  [K in keyof AppControlConfig]: AppControlConfig[K] extends boolean ? K : never;
}[keyof AppControlConfig];

const FEATURE_TOGGLES: Array<{
  key: BooleanControlKey;
  title: string;
  description: string;
}> = [
  {
    key: 'allowGuestMode',
    title: 'Guest Mode Browsing',
    description: 'Allow visitors to browse tournaments, rankings, and verification without signing in.',
  },
  {
    key: 'allowNewRegistrations',
    title: 'New Player Sign-Up (CKC ID)',
    description: 'Enable or pause new account creation and CKC Player ID enrollment from mobile.',
  },
  {
    key: 'allowTournamentRegistration',
    title: 'Tournament Entries on Mobile',
    description: 'Master switch controlling mobile tournament registration & checkout forms.',
  },
  {
    key: 'allowCoupons',
    title: 'Promo Coupons in Checkout',
    description: 'Show or hide discount coupon entry during tournament registration.',
  },
  {
    key: 'enableLivePairings',
    title: 'Live Pairings & Standings',
    description: 'Enable live Swiss/Round-Robin pairings, board results, and standings screens.',
  },
  {
    key: 'enableDigitalWallet',
    title: 'Digital Entry Pass Wallet',
    description: 'Allow players to view digital entry passes, QR check-in codes, and receipts.',
  },
  {
    key: 'enableAcademy',
    title: 'CKC Chess Academy',
    description: 'Enable Academy curriculum, waitlist, puzzles, and progress inside the mobile app.',
  },
  {
    key: 'enableLichessTools',
    title: 'Lichess Daily Puzzle & Lookup',
    description: 'Show Lichess daily puzzle and rating lookup tools inside mobile.',
  },
  {
    key: 'enableBlogAndArticles',
    title: 'Club Blog & News Articles',
    description: 'Display club announcements and published articles on the mobile home feed.',
  },
  {
    key: 'enableStaffWorkspace',
    title: 'Staff & Arbiter Workspace',
    description: 'Allow authorized staff/arbiters to open the Staff Operations mobile portal.',
  },
  {
    key: 'enableQrCheckInScanner',
    title: 'Staff QR Check-In Camera',
    description: 'Enable camera QR check-in scanning inside Staff Operations.',
  },
  {
    key: 'requireBiometricForStaff',
    title: 'Enforce Staff Biometric Lock',
    description: 'Require fingerprint / Face ID unlock when staff accounts resume the app.',
  },
];

export const AdminAppControlView: React.FC<AdminAppControlViewProps> = ({
  onToast,
  onError,
}) => {
  const { isAdmin } = useAuth();
  const [form, setForm] = useState<AppControlConfig>(DEFAULT_CONTROL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadControl = useCallback(async () => {
    setLoading(true);
    try {
      const { control } = await ckcService.adminApi.getAppControl();
      setForm(control);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load App Control configuration.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    if (isAdmin) void loadControl();
  }, [isAdmin, loadControl]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-rose-200 p-6 text-rose-700">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-5 w-5" />
          Super Admin Restricted
        </div>
        <p className="mt-2 text-sm text-[#475467]">
          App Control requires Super Admin (`admin`) privileges.
        </p>
      </div>
    );
  }

  const toggleField = (key: BooleanControlKey) => {
    setForm((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleGateway = (gw: keyof AppControlConfig['allowPaymentGateways']) => {
    setForm((prev) => ({
      ...prev,
      allowPaymentGateways: {
        ...prev.allowPaymentGateways,
        [gw]: !prev.allowPaymentGateways[gw],
      },
    }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const { control } = await ckcService.adminApi.saveAppControl(form);
      setForm(control);
      onToast('App Control saved and pushed live to Chess Knight Club mobile app.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save App Control.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EAECF0] p-5">
        <div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-amber-700" />
            <h2 className="text-lg font-bold text-[#101828]">App Control Center</h2>
          </div>
          <p className="mt-1 text-xs text-[#667085]">
            Control every aspect of the Chess Knight Club mobile application remotely in real time:
            home hero copy, urgent banners, feature modules, payment gateways, staff security, and
            read-only kill switches.
          </p>
          {form.updatedAt && (
            <p className="mt-1 text-[11px] text-[#667085]">
              Last pushed: {new Date(form.updatedAt).toLocaleString()}
              {form.updatedBy ? ` by ${form.updatedBy}` : ''}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadControl()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F2F4F7]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Reload
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-black hover:bg-amber-300 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Pushing Live...' : 'Save & Push Live'}
          </button>
        </div>
      </div>

      {/* Emergency Kill Switch / Read-Only Mode */}
      <div
        className={`bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border p-5 ${
          form.readOnlyMode ? 'border-rose-200 bg-rose-50' : 'border-[#EAECF0]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-700" />
            <h3 className="text-sm font-bold text-[#101828]">Emergency Read-Only Kill Switch</h3>
          </div>
          <button
            type="button"
            onClick={() => toggleField('readOnlyMode')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#101828]"
          >
            {form.readOnlyMode ? (
              <ToggleRight className="h-6 w-6 text-rose-700" />
            ) : (
              <ToggleLeft className="h-6 w-6 text-[#667085]" />
            )}
            {form.readOnlyMode ? 'READ-ONLY LOCK ACTIVE' : 'Normal Write Access'}
          </button>
        </div>
        <input
          value={form.readOnlyMessage}
          onChange={(e) => setForm((p) => ({ ...p, readOnlyMessage: e.target.value }))}
          placeholder="Message displayed when mobile write operations are paused"
          className="mt-3 w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
        />
      </div>

      {/* Home Screen Hero & Urgent Broadcast Banner */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-3 rounded-2xl border border-[#EAECF0] p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-700" />
            <h3 className="text-sm font-bold text-[#101828]">Mobile Home Hero &amp; Branding</h3>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Top Status Pill / Badge</span>
            <input
              value={form.heroBadge}
              onChange={(e) => setForm((p) => ({ ...p, heroBadge: e.target.value }))}
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Hero Headline</span>
            <input
              value={form.heroTitle}
              onChange={(e) => setForm((p) => ({ ...p, heroTitle: e.target.value }))}
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Hero Subtitle</span>
            <textarea
              rows={2}
              value={form.heroSubtitle}
              onChange={(e) => setForm((p) => ({ ...p, heroSubtitle: e.target.value }))}
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Tagline</span>
              <input
                value={form.tagline}
                onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Default App Theme</span>
              <select
                value={form.defaultThemeMode}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    defaultThemeMode: e.target.value as AppControlConfig['defaultThemeMode'],
                  }))
                }
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              >
                <option value="system">Follow Phone System</option>
                <option value="dark">Obsidian Dark</option>
                <option value="light">Ivory Light</option>
              </select>
            </label>
          </div>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-3 rounded-2xl border border-[#EAECF0] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-amber-700" />
              <h3 className="text-sm font-bold text-[#101828]">Live In-App Broadcast Banner</h3>
            </div>
            <button
              type="button"
              onClick={() => toggleField('announcementBannerEnabled')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101828]"
            >
              {form.announcementBannerEnabled ? (
                <ToggleRight className="h-6 w-6 text-emerald-700" />
              ) : (
                <ToggleLeft className="h-6 w-6 text-[#667085]" />
              )}
              {form.announcementBannerEnabled ? 'Visible' : 'Hidden'}
            </button>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Banner Tone</span>
            <select
              value={form.announcementBannerTone}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  announcementBannerTone: e.target.value as AppControlConfig['announcementBannerTone'],
                }))
              }
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            >
              <option value="gold">Royal Gold (Tournament Alert)</option>
              <option value="info">Info (Club Notice)</option>
              <option value="warning">Amber Warning (Deadline / Venue Change)</option>
            </select>
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Banner Message</span>
            <textarea
              rows={2}
              value={form.announcementBannerText}
              onChange={(e) =>
                setForm((p) => ({ ...p, announcementBannerText: e.target.value }))
              }
              placeholder="e.g. Round 3 pairings are live! Report to Board 15 minutes before start."
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>

          {/* Payment Gateways */}
          <div className="border-t border-[#EAECF0] pt-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[#101828]">
              <CreditCard className="h-3.5 w-3.5 text-amber-700" />
              Enabled Mobile Payment Gateways
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(['razorpay', 'cashfree', 'phonepe', 'payu'] as const).map((gw) => (
                <label
                  key={gw}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold capitalize text-[#344054]"
                >
                  <input
                    type="checkbox"
                    checked={form.allowPaymentGateways[gw]}
                    onChange={() => toggleGateway(gw)}
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  {gw}
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Feature & Module Switches */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-[#EAECF0] p-5">
        <div className="mb-4 flex items-center gap-2">
          <Lock className="h-4 w-4 text-amber-700" />
          <h3 className="text-sm font-bold text-[#101828]">Feature Modules &amp; Workspace Permissions</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_TOGGLES.map((item) => {
            const active = Boolean(form[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleField(item.key)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-emerald-200 bg-emerald-50'
                    : 'border-[#EAECF0] bg-[#F9FAFB] opacity-75'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#101828]">{item.title}</span>
                  {active ? (
                    <ToggleRight className="h-5 w-5 shrink-0 text-emerald-700" />
                  ) : (
                    <ToggleLeft className="h-5 w-5 shrink-0 text-[#667085]" />
                  )}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#667085]">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Contact, Social & Support Links */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-[#EAECF0] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4 text-amber-700" />
          <h3 className="text-sm font-bold text-[#101828]">Support &amp; Club Links Inside App</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Support Email</span>
            <input
              value={form.supportEmail}
              onChange={(e) => setForm((p) => ({ ...p, supportEmail: e.target.value }))}
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Support Phone / WhatsApp</span>
            <input
              value={form.supportPhone}
              onChange={(e) => setForm((p) => ({ ...p, supportPhone: e.target.value }))}
              placeholder="+91 98..."
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">Instagram Handle</span>
            <input
              value={form.instagramHandle}
              onChange={(e) => setForm((p) => ({ ...p, instagramHandle: e.target.value }))}
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">WhatsApp Community Link</span>
            <input
              value={form.whatsappInviteUrl}
              onChange={(e) => setForm((p) => ({ ...p, whatsappInviteUrl: e.target.value }))}
              placeholder="https://chat.whatsapp.com/..."
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>
        </div>
      </div>
    </form>
  );
};
