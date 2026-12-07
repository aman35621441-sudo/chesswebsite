import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { AdminPushNotificationsView } from './AdminPushNotificationsView';
import {
  AdminEmailCenterResponse,
  EmailTargetGroup,
  EmailTemplateKey,
  ManagedTournament,
} from '../../types/ckc';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.readAsDataURL(file);
  });
}

interface AdminEmailCenterViewProps {
  tournaments: ManagedTournament[];
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

export const AdminEmailCenterView: React.FC<AdminEmailCenterViewProps> = ({
  tournaments,
  onToast,
  onError,
}) => {
  const [centerMode, setCenterMode] = useState<'email' | 'push'>('email');
  const [data, setData] = useState<AdminEmailCenterResponse | null>(null);
  const [templateKey, setTemplateKey] = useState<EmailTemplateKey>('welcome');
  const [targetGroup, setTargetGroup] = useState<EmailTargetGroup>('single');
  const [tournamentId, setTournamentId] = useState('');
  const [singleEmail, setSingleEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [confirmedBulk, setConfirmedBulk] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);
  const [showFormattedPreview, setShowFormattedPreview] = useState(false);

  const loadCenter = useCallback(async () => {
    try {
      const res = await ckcService.adminApi.getEmailCenter();
      setData(res);
      if (!subject && res.templates.length > 0) {
        setTemplateKey(res.templates[0].key);
        setSubject(res.templates[0].subject);
        setBodyText(res.templates[0].bodyText);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load Email Center.');
    }
  }, [onError, subject]);

  useEffect(() => {
    void loadCenter();
  }, [loadCenter]);

  if (!data) {
    return (
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-8 text-center text-xs text-[#667085]">
        Loading email templates, Zoho SMTP status, and audience counts...
      </div>
    );
  }

  const resolvedRecipientCount =
    targetGroup === 'single'
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(singleEmail.trim())
        ? 1
        : 0
      : data.recipientCounts[targetGroup] ?? 0;

  const targetOptions: Array<{ value: EmailTargetGroup; label: string }> = [
    { value: 'single', label: 'Single Recipient Email' },
    { value: 'all_players', label: `All Registered Players (${data.recipientCounts.all_players})` },
    {
      value: 'confirmed_players',
      label: `Confirmed Tournament Registrations (${data.recipientCounts.confirmed_players})`,
    },
    {
      value: 'pending_players',
      label: `Pending Payment Registrations (${data.recipientCounts.pending_players})`,
    },
    { value: 'category_u19', label: `Category: Under 19 (${data.recipientCounts.category_u19})` },
    { value: 'category_u15', label: `Category: Under 15 (${data.recipientCounts.category_u15})` },
    { value: 'category_u13', label: `Category: Under 13 (${data.recipientCounts.category_u13})` },
    { value: 'category_open', label: `Category: Open (${data.recipientCounts.category_open})` },
    { value: 'waitlist', label: `CKC Academy Waitlist (${data.recipientCounts.waitlist})` },
    { value: 'marketing_leads', label: `Tournament Marketing Leads (${data.recipientCounts.marketing_leads ?? 0})` },
  ];

  const fillTournamentTemplate = (tId: string) => {
    const t = tournaments.find((x) => x.id === tId) ?? tournaments[0];
    if (!t) return;
    const cats = (t.categories ?? []).map((c) => `${c.name} (₹${c.entryFeeInr})`).join(' • ');
    setTemplateKey('tournament_promo');
    setTournamentId(t.id);
    setSubject(`${t.title}${t.seasonLabel ? ` — ${t.seasonLabel}` : ''} | Registrations Open!`);
    setBodyText(
      `Dear {{player_name}},\n\nYou are invited to register for ${t.title}${t.seasonLabel ? ` (${t.seasonLabel})` : ''}!\n\n• Dates: ${t.startDateLabel || 'TBA'}\n• Venue: ${t.venue || 'Firozabad, Uttar Pradesh'}\n• Total Prize Pool: ₹${Number(t.prizePoolInr ?? 0).toLocaleString('en-IN')}\n${cats ? `• Categories & Entry Fees: ${cats}\n` : ''}• Official CKC Certificates & Medals\n\nRegister online now: https://www.chessknightclub.in/tournaments/${t.id}\n\nWarm regards,\nTeam Chess Knight Club`
    );
    setImageUrl(t.posterUrl || 'https://www.chessknightclub.in/images/tournament-showcase.jpg');
  };

  const handleTemplateSelect = (key: EmailTemplateKey) => {
    setTemplateKey(key);
    if (key === 'tournament_promo' && tournaments.length > 0) {
      fillTournamentTemplate(tournamentId || tournaments[0].id);
      return;
    }
    const tpl = data.templates.find((t) => t.key === key);
    if (tpl) {
      setSubject(tpl.subject);
      setBodyText(tpl.bodyText);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    if (resolvedRecipientCount === 0) {
      onError('Please choose an audience or valid email with at least 1 recipient.');
      return;
    }
    if (!confirmedBulk) {
      onError(
        `Please check the confirmation box verifying dispatch to ${resolvedRecipientCount} recipient(s).`
      );
      return;
    }

    setSending(true);
    try {
      const res = await ckcService.adminApi.sendEmailCampaign({
        templateKey,
        targetGroup,
        tournamentId: tournamentId || undefined,
        singleEmail: targetGroup === 'single' ? singleEmail.trim() : undefined,
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        imageUrl: imageUrl.trim() || undefined,
        confirmRecipientCount: resolvedRecipientCount,
      });
      setConfirmedBulk(false);
      onToast(
        res.campaign.delivery_status === 'sent'
          ? `Sent formatted email to ${res.campaign.sent_count} recipient(s) from ${data.smtpStatus.user}.`
          : `Campaign logged (${res.campaign.delivery_status}): ${res.campaign.error_summary || `${res.campaign.recipient_count} recipient(s)`}.`
      );
      await loadCenter();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to send email campaign.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifySmtp = async () => {
    setVerifyingSmtp(true);
    onError('');
    try {
      const check = await ckcService.adminApi.verifySmtpConnection();
      if (check.verified) {
        onToast(`Zoho Mail SMTP authenticated cleanly (${check.user} via ${check.host}:${check.port}).`);
      } else {
        onError(check.error || 'Zoho SMTP verification failed.');
      }
      await loadCenter();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'SMTP verification failed.');
    } finally {
      setVerifyingSmtp(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#EAECF0] pb-3">
        <button
          type="button"
          onClick={() => setCenterMode('email')}
          className={`rounded-full px-4 py-2 text-xs font-bold transition ${
            centerMode === 'email'
              ? 'bg-[#6D4AFF] text-white'
              : 'border border-[#EAECF0] bg-white/[0.04] text-[#475467] hover:text-[#101828]'
          }`}
        >
          Zoho Email Campaigns
        </button>
        <button
          type="button"
          onClick={() => setCenterMode('push')}
          className={`rounded-full px-4 py-2 text-xs font-bold transition ${
            centerMode === 'push'
              ? 'bg-amber-400 text-black'
              : 'border border-amber-400/35 bg-amber-50 text-amber-700 hover:bg-amber-50'
          }`}
        >
          Mobile Push Notifications Centre
        </button>
      </div>

      {centerMode === 'push' ? (
        <AdminPushNotificationsView tournaments={tournaments} onToast={onToast} onError={onError} />
      ) : (
        <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-[#101828]">
            Targeted Email &amp; Notification Center
          </h3>
          <p className="text-xs text-[#667085]">
            Dispatches formatted CKC emails from <strong className="text-[#101828]">&quot;Chess Knight Club&quot; &lt;{data.smtpStatus.user || 'business@chessknightclub.in'}&gt;</strong> via Zoho Mail SMTP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono-id text-[10px] font-semibold uppercase ${
              data.smtpStatus.configured
                ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                : 'border-amber-400/40 bg-amber-50 text-amber-700'
            }`}
          >
            {data.smtpStatus.configured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Zoho SMTP Ready ({data.smtpStatus.user})
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                SMTP Password Not Configured
              </>
            )}
          </span>
          <button
            type="button"
            disabled={verifyingSmtp}
            onClick={() => void handleVerifySmtp()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD] disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {verifyingSmtp ? 'Testing SMTP...' : 'Test Zoho SMTP'}
          </button>
        </div>
      </div>

      {/* Compose Form */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-4 text-xs"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block font-semibold text-[#344054]">Email Template</label>
            <select
              value={templateKey}
              onChange={(e) => handleTemplateSelect(e.target.value as EmailTemplateKey)}
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            >
              {data.templates.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#344054]">Target Audience</label>
            <select
              value={targetGroup}
              onChange={(e) => {
                setTargetGroup(e.target.value as EmailTargetGroup);
                setConfirmedBulk(false);
              }}
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            >
              {targetOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {targetGroup === 'single' ? (
            <div>
              <label className="block font-semibold text-[#344054]">Recipient Email</label>
              <input
                type="email"
                required
                placeholder="player@example.com"
                value={singleEmail}
                onChange={(e) => {
                  setSingleEmail(e.target.value);
                  setConfirmedBulk(false);
                }}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          ) : (
            <div>
              <label className="block font-semibold text-[#344054]">
                Tournament Scope (Optional)
              </label>
              <select
                value={tournamentId}
                onChange={(e) => setTournamentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              >
                <option value="">All Tournaments</option>
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block font-semibold text-[#344054]">
                Email Subject (Supports {'{{player_name}}'}, {'{{ckc_player_id}}'})
              </label>
              {tournaments.length > 0 && (
                <button
                  type="button"
                  onClick={() => fillTournamentTemplate(tournamentId || tournaments[0].id)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Fill Premade Tournament Info &amp; Poster
                </button>
              )}
            </div>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#344054]">
              Tournament Image / Poster URL (Optional — Embedded in Email)
            </label>
            <div className="mt-1 flex gap-2">
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://www.chessknightclub.in/images/tournament-showcase.jpg"
                className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[11px] text-[#101828]"
              />
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-semibold text-[#101828] hover:bg-[#F2F4F7]">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingImage ? '...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploadingImage}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingImage(true);
                    try {
                      const dataUrl = await readFileAsDataUrl(file);
                      const up = await ckcService.adminApi.uploadCmsImage('email-center', dataUrl);
                      setImageUrl(up.url);
                      onToast('Email poster image uploaded.');
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Failed to upload image.');
                    } finally {
                      setUploadingImage(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="block font-semibold text-[#344054]">Message Body</label>
            <button
              type="button"
              onClick={() => setShowFormattedPreview((p) => !p)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475467] hover:text-[#101828]"
            >
              <Eye className="h-3.5 w-3.5" />
              {showFormattedPreview ? 'Hide Formatted Preview' : 'Preview Official HTML Format'}
            </button>
          </div>
          <textarea
            rows={6}
            required
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          />
        </div>

        {showFormattedPreview && (
          <div className="overflow-hidden rounded-2xl border border-[#D0D5DD] bg-white text-zinc-900 shadow-xl">
            <div className="bg-black px-5 py-4 text-white">
              <p className="font-mono-id text-[10px] uppercase tracking-[0.2em] text-[#667085]">
                Chess Knight Club &bull; Official Communication
              </p>
              <h5 className="mt-1 text-base font-bold">
                {subject.replaceAll('{{player_name}}', 'Player Name').replaceAll('{{ckc_player_id}}', 'CKC-2026-000001')}
              </h5>
            </div>
            <div className="space-y-3 p-5 text-xs leading-relaxed">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-2 text-[11px] text-zinc-600">
                <span>
                  From: <strong className="text-black">&quot;Chess Knight Club&quot; &lt;{data.smtpStatus.user || 'business@chessknightclub.in'}&gt;</strong>
                </span>
                <span className="font-mono-id rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-zinc-800">
                  ID: CKC-2026-000001
                </span>
              </div>
              {imageUrl && (
                <div className="overflow-hidden rounded-xl border border-zinc-200">
                  <img src={imageUrl} alt="Email Banner Preview" className="max-h-56 w-full object-cover" />
                </div>
              )}
              <div className="whitespace-pre-wrap text-zinc-800">
                {bodyText
                  .replaceAll('{{player_name}}', 'Player Name')
                  .replaceAll('{{ckc_player_id}}', 'CKC-2026-000001')}
              </div>
              <div className="rounded-lg border-l-4 border-black bg-zinc-100 p-3 text-[11px] text-zinc-700">
                <strong>Official Chess Knight Club Desk</strong> — Sent via{' '}
                <strong>{data.smtpStatus.user || 'business@chessknightclub.in'}</strong> • chessknightclub.in
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
          <label className="flex cursor-pointer items-center gap-2 text-[#344054]">
            <input
              type="checkbox"
              checked={confirmedBulk}
              onChange={(e) => setConfirmedBulk(e.target.checked)}
            />
            <span>
              I confirm sending this communication to{' '}
              <strong className="text-[#101828]">{resolvedRecipientCount}</strong> verified recipient(s).
            </span>
          </label>

          <button
            type="submit"
            disabled={sending || resolvedRecipientCount === 0}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-5 py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {sending
              ? 'Dispatching...'
              : `Dispatch to ${resolvedRecipientCount} Recipient(s)`}
          </button>
        </div>
      </form>

      {/* Campaign History */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#EAECF0] px-5 py-3.5">
          <h4 className="inline-flex items-center gap-2 font-display text-sm font-bold text-[#101828]">
            <Mail className="h-4 w-4" />
            Sent Communication Campaigns ({data.campaigns.length})
          </h4>
          <span className="inline-flex items-center gap-1 font-mono-id text-[10px] text-[#667085]">
            <Users className="h-3.5 w-3.5" />
            Deduplicated per dispatch
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase text-[#667085]">
            <tr>
              <th className="px-4 py-3">Date &amp; Template</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Audience</th>
              <th className="px-4 py-3">Delivered</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
            {data.campaigns.map((cmp) => (
              <tr key={cmp.id} className="hover:bg-white/[0.03]">
                <td className="px-4 py-3">
                  <p className="font-mono-id text-[11px] text-[#101828]">
                    {new Date(cmp.created_at).toLocaleString('en-IN')}
                  </p>
                  <p className="font-mono-id text-[10px] uppercase text-[#667085]">
                    {cmp.template_key}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#101828]">{cmp.subject}</p>
                  {cmp.recipient_sample.length > 0 && (
                    <p className="font-mono-id text-[10px] text-[#667085]">
                      To: {cmp.recipient_sample.slice(0, 3).join(', ')}
                      {cmp.recipient_count > 3 ? ` +${cmp.recipient_count - 3} more` : ''}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 font-mono-id text-[11px] text-[#475467]">
                  {cmp.target_group}
                </td>
                <td className="px-4 py-3">
                  {cmp.sent_count} / {cmp.recipient_count}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                      cmp.delivery_status === 'sent'
                        ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                        : 'border-amber-400/40 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {cmp.delivery_status}
                  </span>
                </td>
              </tr>
            ))}
            {data.campaigns.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#667085]">
                  No email campaigns dispatched yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      )}
    </div>
  );
};
