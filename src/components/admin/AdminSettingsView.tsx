import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { useAuth } from '../../contexts/AuthContext';
import { AdminSettingsResponse, ClubSettingsConfig, DowntimeConfig } from '../../types/ckc';
import { PasswordInput } from '../PasswordInput';

interface AdminSettingsViewProps {
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  onToast,
  onError,
}) => {
  const { isAdmin } = useAuth();
  const [data, setData] = useState<AdminSettingsResponse | null>(null);
  const [form, setForm] = useState<ClubSettingsConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [downtime, setDowntime] = useState<DowntimeConfig>({
    enabled: false,
    title: 'Website Under Development & Scheduled Maintenance',
    message:
      'Chess Knight Club is currently undergoing scheduled development and system upgrades. We will be back online shortly.',
    startsAt: '',
    endsAt: '',
    notifyUsers: true,
  });
  const [downtimeBusy, setDowntimeBusy] = useState(false);

  useEffect(() => {
    void Promise.all([
      ckcService.adminApi.getAdminSettings(),
      ckcService.adminApi.getDowntimeConfig().catch(() => null),
    ])
      .then(([res, dt]) => {
        setData(res);
        setForm(res.settings);
        if (dt) setDowntime(dt);
      })
      .catch((err) => {
        onError(err instanceof Error ? err.message : 'Failed to load club settings.');
      });
  }, [onError]);

  if (!data || !form) {
    return (
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-8 text-center text-xs text-[#667085]">
        Loading Club, Gateway &amp; Security diagnostics...
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    onError('');
    try {
      const updated = await ckcService.adminApi.saveAdminSettings(form);
      setData(updated);
      setForm(updated.settings);
      onToast('Saved Club & Registration Settings.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save club settings.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    if (newPassword.length < 8) {
      onError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onError('New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      await ckcService.adminApi.changeMyPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast('Your administrator password has been rotated safely.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setBusy(false);
    }
  };

  const { diagnostics } = data;

  const handleSaveDowntime = async (e: React.FormEvent) => {
    e.preventDefault();
    setDowntimeBusy(true);
    onError('');
    try {
      const res = await ckcService.adminApi.saveDowntimeConfig({
        ...downtime,
        sendEmailsNow: downtime.enabled && downtime.notifyUsers,
      });
      setDowntime(res.downtime);
      if (downtime.enabled) {
        onToast(
          `Downtime Mode ENABLED. ${
            res.emailsSentCount
              ? `Sent maintenance email notice to ${res.emailsSentCount} players & staff.`
              : 'Public site now shows maintenance page (Admin & Staff login still active).'
          }`
        );
      } else {
        onToast('Downtime Mode DISABLED. Website is back live for all visitors.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update downtime settings.');
    } finally {
      setDowntimeBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-xl font-bold text-[#101828]">
          Club, Gateway &amp; Security Settings
        </h3>
        <p className="text-xs text-[#667085]">
          Organization defaults, registration guardrails, live payment gateway &amp; SMTP diagnostics, and credential security.
        </p>
      </div>

      {/* Scheduled Downtime / Maintenance Mode */}
      <form
        onSubmit={(e) => void handleSaveDowntime(e)}
        className={`rounded-2xl border p-6 space-y-4 text-xs ${
          downtime.enabled
            ? 'border-amber-200 bg-amber-50'
            : 'bg-white border border-[#EAECF0] shadow-2xs text-[#101828] border-[#EAECF0]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 ${downtime.enabled ? 'text-amber-700' : 'text-[#475467]'}`}
            />
            <div>
              <h4 className="font-display text-base font-bold text-[#101828]">
                Website Downtime &amp; Development Mode
              </h4>
              <p className="text-[11px] text-[#667085]">
                When enabled, public pages &amp; player portal show the maintenance screen while Admin &amp; Staff login stays active.
              </p>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3.5 py-1.5 font-bold">
            <input
              type="checkbox"
              checked={downtime.enabled}
              onChange={(e) => setDowntime({ ...downtime, enabled: e.target.checked })}
            />
            <span className={downtime.enabled ? 'text-amber-700' : 'text-[#475467]'}>
              {downtime.enabled ? 'DOWNTIME ACTIVE' : 'Enable Downtime Mode'}
            </span>
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="block font-semibold text-[#344054]">Maintenance Headline</label>
            <input
              required
              value={downtime.title}
              onChange={(e) => setDowntime({ ...downtime, title: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-[#344054]">Downtime Starts</label>
              <input
                type="datetime-local"
                value={downtime.startsAt}
                onChange={(e) => setDowntime({ ...downtime, startsAt: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Downtime Ends</label>
              <input
                type="datetime-local"
                value={downtime.endsAt}
                onChange={(e) => setDowntime({ ...downtime, endsAt: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-[#344054]">Maintenance Details / Message</label>
          <textarea
            rows={2}
            required
            value={downtime.message}
            onChange={(e) => setDowntime({ ...downtime, message: e.target.value })}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-[#344054]">
            <input
              type="checkbox"
              checked={downtime.notifyUsers}
              onChange={(e) => setDowntime({ ...downtime, notifyUsers: e.target.checked })}
            />
            <Mail className="h-3.5 w-3.5 text-[#d4af37]" />
            <span>Automatically email all active Players &amp; Staff when downtime is enabled</span>
          </label>
          <div className="flex items-center gap-3">
            {downtime.lastNotifiedAt && (
              <span className="text-[11px] text-[#667085]">
                Last notified: {new Date(downtime.lastNotifiedAt).toLocaleString('en-IN')} ({downtime.lastNotifiedCount ?? 0} sent)
              </span>
            )}
            <button
              type="submit"
              disabled={downtimeBusy || !isAdmin}
              className="inline-flex items-center gap-2 rounded-full bg-[#6D4AFF] px-5 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {!isAdmin
                ? 'Super Admin Only'
                : downtimeBusy
                  ? 'Saving & Sending...'
                  : downtime.enabled
                    ? 'Save & Activate Downtime'
                    : 'Save Downtime Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Live Infrastructure Diagnostics */}
      <div className="grid gap-4 md:grid-cols-3 text-xs">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#101828]" />
            <h4 className="font-display text-sm font-bold text-[#101828]">
              Storage &amp; Session Runtime
            </h4>
          </div>
          <p className="text-[#475467]">
            Database Engine:{' '}
            <strong className="font-mono-id text-[#101828]">{diagnostics.storageEngine}</strong>
          </p>
          <p className="text-[#475467]">
            Environment:{' '}
            <strong className="font-mono-id text-[#101828]">{diagnostics.nodeEnv}</strong>
          </p>
          <p className="text-[#475467]">
            JWT Secret:{' '}
            <strong
              className={
                diagnostics.hasExplicitJwtSecret ? 'text-emerald-700' : 'text-amber-700'
              }
            >
              {diagnostics.hasExplicitJwtSecret
                ? 'Configured in .env'
                : 'Ephemeral Dev Key'}
            </strong>
          </p>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#101828]" />
            <h4 className="font-display text-sm font-bold text-[#101828]">
              Payment Gateway Readiness
            </h4>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 font-mono-id text-[11px]">
            {(
              Object.entries(diagnostics.gateways) as Array<[string, boolean]>
            ).map(([gw, ok]) => (
              <div
                key={gw}
                className={`rounded-lg border px-2.5 py-1.5 uppercase ${
                  ok
                    ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                    : 'border-[#EAECF0] bg-[#F9FAFB] text-[#667085]'
                }`}
              >
                {gw}: {ok ? 'Ready' : 'Env Pending'}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#101828]" />
            <h4 className="font-display text-sm font-bold text-[#101828]">
              Zoho Mail SMTP Channel
            </h4>
          </div>
          <p className="text-[#475467]">
            Sender:{' '}
            <strong className="font-mono-id text-[#101828]">{diagnostics.smtpUser}</strong>
          </p>
          <p className="inline-flex items-center gap-1.5 text-[#475467]">
            {diagnostics.smtpConfigured ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
            )}
            <span>
              {diagnostics.smtpConfigured
                ? 'Credentials Loaded & Ready'
                : 'SMTP Password Needed in .env'}
            </span>
          </p>
        </div>
      </div>

      {/* Forms */}
      <div className="grid gap-6 lg:grid-cols-12 text-xs">
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-4 lg:col-span-7"
        >
          <h4 className="font-display text-base font-bold text-[#101828]">
            Club Organization &amp; Registration Policies
          </h4>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#344054]">Organization Name</label>
              <input
                value={form.organizationName}
                onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">
                Club Registration / Affiliation Code
              </label>
              <input
                value={form.registrationCode}
                onChange={(e) => setForm({ ...form, registrationCode: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">
                Certificate Signatory Name
              </label>
              <input
                value={form.certificateSignatoryName}
                onChange={(e) =>
                  setForm({ ...form, certificateSignatoryName: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">
                Certificate Signatory Title
              </label>
              <input
                value={form.certificateSignatoryTitle}
                onChange={(e) =>
                  setForm({ ...form, certificateSignatoryTitle: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2.5">
              <span>Allow Public Tournament Registrations</span>
              <input
                type="checkbox"
                checked={form.allowPublicRegistrations}
                onChange={(e) =>
                  setForm({ ...form, allowPublicRegistrations: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2.5">
              <span>Require Verified CKC KYC Before Tournament Entry</span>
              <input
                type="checkbox"
                checked={form.requireKycForTournament}
                onChange={(e) =>
                  setForm({ ...form, requireKycForTournament: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2.5">
              <span>Enable Portal Maintenance Banner Mode</span>
              <input
                type="checkbox"
                checked={form.maintenanceMode}
                onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
              />
            </label>
          </div>

          {form.maintenanceMode && (
            <div>
              <label className="block font-semibold text-[#344054]">
                Maintenance Notice Text
              </label>
              <input
                value={form.maintenanceBannerText}
                onChange={(e) =>
                  setForm({ ...form, maintenanceBannerText: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-5 py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {busy ? 'Saving...' : 'Save Club & Policy Settings'}
          </button>
        </form>

        {/* Rotate Current Admin Password */}
        <form
          onSubmit={(e) => void handlePasswordChange(e)}
          className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-4 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#101828]" />
            <h4 className="font-display text-base font-bold text-[#101828]">
              Rotate My Account Password
            </h4>
          </div>
          <p className="text-[#667085]">
            Requires current password verification before hashing the new credential using scrypt on the backend.
          </p>

          <div>
            <label className="block font-semibold text-[#344054]">Current Password</label>
            <PasswordInput
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              wrapperClassName="mt-1"
              className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">
              New Password (min 8 chars)
            </label>
            <PasswordInput
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              wrapperClassName="mt-1"
              className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#344054]">Confirm New Password</label>
            <PasswordInput
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              wrapperClassName="mt-1"
              className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full border border-[#EAECF0] bg-[#6D4AFF]/10 py-2.5 text-xs font-bold text-[#101828] hover:bg-white hover:text-[#101828] disabled:opacity-50"
          >
            Update My Password
          </button>
        </form>
      </div>
    </div>
  );
};
