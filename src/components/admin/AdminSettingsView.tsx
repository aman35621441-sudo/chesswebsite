import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { AdminSettingsResponse, ClubSettingsConfig } from '../../types/ckc';
import { PasswordInput } from '../PasswordInput';

interface AdminSettingsViewProps {
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  onToast,
  onError,
}) => {
  const [data, setData] = useState<AdminSettingsResponse | null>(null);
  const [form, setForm] = useState<ClubSettingsConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    void ckcService.adminApi
      .getAdminSettings()
      .then((res) => {
        setData(res);
        setForm(res.settings);
      })
      .catch((err) => {
        onError(err instanceof Error ? err.message : 'Failed to load club settings.');
      });
  }, [onError]);

  if (!data || !form) {
    return (
      <div className="liquid-glass rounded-2xl p-8 text-center text-xs text-zinc-400">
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

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-xl font-bold text-white">
          Club, Gateway &amp; Security Settings
        </h3>
        <p className="text-xs text-zinc-400">
          Organization defaults, registration guardrails, live payment gateway &amp; SMTP diagnostics, and credential security.
        </p>
      </div>

      {/* Live Infrastructure Diagnostics */}
      <div className="grid gap-4 md:grid-cols-3 text-xs">
        <div className="liquid-glass rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-white" />
            <h4 className="font-display text-sm font-bold text-white">
              Storage &amp; Session Runtime
            </h4>
          </div>
          <p className="text-zinc-300">
            Database Engine:{' '}
            <strong className="font-mono-id text-white">{diagnostics.storageEngine}</strong>
          </p>
          <p className="text-zinc-300">
            Environment:{' '}
            <strong className="font-mono-id text-white">{diagnostics.nodeEnv}</strong>
          </p>
          <p className="text-zinc-300">
            JWT Secret:{' '}
            <strong
              className={
                diagnostics.hasExplicitJwtSecret ? 'text-emerald-300' : 'text-amber-300'
              }
            >
              {diagnostics.hasExplicitJwtSecret
                ? 'Configured in .env'
                : 'Ephemeral Dev Key'}
            </strong>
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-white" />
            <h4 className="font-display text-sm font-bold text-white">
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
                    ? 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                    : 'border-white/15 bg-black/45 text-zinc-400'
                }`}
              >
                {gw}: {ok ? 'Ready' : 'Env Pending'}
              </div>
            ))}
          </div>
        </div>

        <div className="liquid-glass rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-white" />
            <h4 className="font-display text-sm font-bold text-white">
              Zoho Mail SMTP Channel
            </h4>
          </div>
          <p className="text-zinc-300">
            Sender:{' '}
            <strong className="font-mono-id text-white">{diagnostics.smtpUser}</strong>
          </p>
          <p className="inline-flex items-center gap-1.5 text-zinc-300">
            {diagnostics.smtpConfigured ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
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
          className="liquid-glass rounded-2xl p-6 space-y-4 lg:col-span-7"
        >
          <h4 className="font-display text-base font-bold text-white">
            Club Organization &amp; Registration Policies
          </h4>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-zinc-200">Organization Name</label>
              <input
                value={form.organizationName}
                onChange={(e) => setForm({ ...form, organizationName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-200">
                Club Registration / Affiliation Code
              </label>
              <input
                value={form.registrationCode}
                onChange={(e) => setForm({ ...form, registrationCode: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 font-mono-id text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-200">
                Certificate Signatory Name
              </label>
              <input
                value={form.certificateSignatoryName}
                onChange={(e) =>
                  setForm({ ...form, certificateSignatoryName: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-200">
                Certificate Signatory Title
              </label>
              <input
                value={form.certificateSignatoryTitle}
                onChange={(e) =>
                  setForm({ ...form, certificateSignatoryTitle: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/45 px-4 py-2.5">
              <span>Allow Public Tournament Registrations</span>
              <input
                type="checkbox"
                checked={form.allowPublicRegistrations}
                onChange={(e) =>
                  setForm({ ...form, allowPublicRegistrations: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/45 px-4 py-2.5">
              <span>Require Verified CKC KYC Before Tournament Entry</span>
              <input
                type="checkbox"
                checked={form.requireKycForTournament}
                onChange={(e) =>
                  setForm({ ...form, requireKycForTournament: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 bg-black/45 px-4 py-2.5">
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
              <label className="block font-semibold text-zinc-200">
                Maintenance Notice Text
              </label>
              <input
                value={form.maintenanceBannerText}
                onChange={(e) =>
                  setForm({ ...form, maintenanceBannerText: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {busy ? 'Saving...' : 'Save Club & Policy Settings'}
          </button>
        </form>

        {/* Rotate Current Admin Password */}
        <form
          onSubmit={(e) => void handlePasswordChange(e)}
          className="liquid-glass rounded-2xl p-6 space-y-4 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-white" />
            <h4 className="font-display text-base font-bold text-white">
              Rotate My Account Password
            </h4>
          </div>
          <p className="text-zinc-400">
            Requires current password verification before hashing the new credential using scrypt on the backend.
          </p>

          <div>
            <label className="block font-semibold text-zinc-200">Current Password</label>
            <PasswordInput
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              wrapperClassName="mt-1"
              className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-200">
              New Password (min 8 chars)
            </label>
            <PasswordInput
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              wrapperClassName="mt-1"
              className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-zinc-200">Confirm New Password</label>
            <PasswordInput
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              wrapperClassName="mt-1"
              className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full border border-white/30 bg-white/10 py-2.5 text-xs font-bold text-white hover:bg-white hover:text-black disabled:opacity-50"
          >
            Update My Password
          </button>
        </form>
      </div>
    </div>
  );
};
