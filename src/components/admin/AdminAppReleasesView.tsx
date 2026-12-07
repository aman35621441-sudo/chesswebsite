import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Eye,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Wrench,
  XCircle,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { useAuth } from '../../contexts/AuthContext';
import type {
  AdminAppReleasesResponse,
  AppReleaseChannel,
  AppReleasePlatform,
  AppReleaseRecord,
  AppReleaseUpdateType,
} from '../../types/ckc';

interface AdminAppReleasesViewProps {
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

const STATUS_BADGES: Record<string, string> = {
  draft: 'border-zinc-500/40 bg-[#F9FAFB] text-[#344054]',
  preview: 'border-sky-200 bg-sky-50 text-sky-700',
  published: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  withdrawn: 'border-amber-200 bg-amber-50 text-amber-700',
  rolled_back: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatBytesLabel(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export const AdminAppReleasesView: React.FC<AdminAppReleasesViewProps> = ({
  onToast,
  onError,
}) => {
  const { isAdmin } = useAuth();
  const [data, setData] = useState<AdminAppReleasesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadingApk, setUploadingApk] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<AppReleasePlatform>('android');
  const [channel, setChannel] = useState<AppReleaseChannel>('production');
  const [updateType, setUpdateType] = useState<AppReleaseUpdateType>('hybrid');
  const [appVersion, setAppVersion] = useState('1.0.2');
  const [nativeVersionCode, setNativeVersionCode] = useState('3');
  const [runtimeVersion, setRuntimeVersion] = useState('1.0.2');
  const [otaUpdateId, setOtaUpdateId] = useState('');
  const [apkDownloadUrl, setApkDownloadUrl] = useState('');
  const [playStoreUrl, setPlayStoreUrl] = useState('');
  const [apkChecksumSha256, setApkChecksumSha256] = useState('');
  const [downloadSizeBytes, setDownloadSizeBytes] = useState('');
  const [minSupportedVersion, setMinSupportedVersion] = useState('1.0.0');
  const [minSupportedVersionCode, setMinSupportedVersionCode] = useState('1');
  const [rolloutPercentage, setRolloutPercentage] = useState('100');
  const [isMandatory, setIsMandatory] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState('');

  const [maintEnabled, setMaintEnabled] = useState(false);
  const [maintMessage, setMaintMessage] = useState(
    'Chess Knight Club mobile services are briefly paused for maintenance.'
  );
  const [previewRelease, setPreviewRelease] = useState<AppReleaseRecord | null>(null);
  const [rollbackTargetByRelease, setRollbackTargetByRelease] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ckcService.adminApi.getAppReleases();
      setData(res);
      setMaintEnabled(res.maintenance.enabled);
      if (res.maintenance.message) setMaintMessage(res.maintenance.message);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load App Management data.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    if (isAdmin) void loadData();
  }, [isAdmin, loadData]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-rose-200 p-6 text-rose-700">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-5 w-5" />
          Super Admin Restricted
        </div>
        <p className="mt-2 text-sm text-[#475467]">
          Mobile application update publishing, APK checksum management, OTA rollbacks, and
          maintenance locks require Super Admin (`admin`) privileges.
        </p>
      </div>
    );
  }

  const resetForm = () => {
    setEditingId(null);
    setPlatform('android');
    setChannel('production');
    setUpdateType('hybrid');
    setAppVersion('1.0.2');
    setNativeVersionCode('3');
    setRuntimeVersion('1.0.2');
    setOtaUpdateId('');
    setApkDownloadUrl('');
    setPlayStoreUrl('');
    setApkChecksumSha256('');
    setDownloadSizeBytes('');
    setMinSupportedVersion('1.0.0');
    setMinSupportedVersionCode('1');
    setRolloutPercentage('100');
    setIsMandatory(false);
    setReleaseNotes('');
  };

  const handleEdit = (rel: AppReleaseRecord) => {
    setEditingId(rel.id);
    setPlatform(rel.platform);
    setChannel(rel.distributionChannel);
    setUpdateType(rel.updateType);
    setAppVersion(rel.appVersion);
    setNativeVersionCode(String(rel.nativeVersionCode));
    setRuntimeVersion(rel.runtimeVersion);
    setOtaUpdateId(rel.otaUpdateId ?? '');
    setApkDownloadUrl(rel.apkDownloadUrl ?? '');
    setPlayStoreUrl(rel.playStoreUrl ?? '');
    setApkChecksumSha256(rel.apkChecksumSha256 ?? '');
    setDownloadSizeBytes(rel.downloadSizeBytes ? String(rel.downloadSizeBytes) : '');
    setMinSupportedVersion(rel.minSupportedVersion);
    setMinSupportedVersionCode(String(rel.minSupportedVersionCode));
    setRolloutPercentage(String(rel.rolloutPercentage));
    setIsMandatory(rel.isMandatory);
    setReleaseNotes(rel.releaseNotes);
  };

  const handleApkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingApk(true);
    try {
      const res = await ckcService.adminApi.uploadAppReleaseApk(file);
      setApkDownloadUrl(res.apkDownloadUrl);
      setApkChecksumSha256(res.apkChecksumSha256);
      setDownloadSizeBytes(String(res.downloadSizeBytes));
      onToast(
        `APK uploaded (${formatBytesLabel(res.downloadSizeBytes)}) via ${res.storageProvider}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'APK upload failed.');
    } finally {
      setUploadingApk(false);
      e.target.value = '';
    }
  };

  const handleSaveRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('form');
    try {
      const payload = {
        platform,
        distributionChannel: channel,
        appVersion: appVersion.trim(),
        nativeVersionCode: Number.parseInt(nativeVersionCode, 10) || 1,
        runtimeVersion: runtimeVersion.trim() || appVersion.trim(),
        otaUpdateId: otaUpdateId.trim() || null,
        updateType,
        releaseNotes: releaseNotes.trim(),
        apkDownloadUrl: apkDownloadUrl.trim() || null,
        playStoreUrl: playStoreUrl.trim() || null,
        apkChecksumSha256: apkChecksumSha256.trim() || null,
        downloadSizeBytes: downloadSizeBytes ? Number.parseInt(downloadSizeBytes, 10) || null : null,
        minSupportedVersion: minSupportedVersion.trim() || '1.0.0',
        minSupportedVersionCode: Number.parseInt(minSupportedVersionCode, 10) || 1,
        isMandatory,
        rolloutPercentage: Number.parseInt(rolloutPercentage, 10) ?? 100,
      };
      if (editingId) {
        await ckcService.adminApi.updateAppRelease(editingId, payload);
        onToast(`Updated release v${payload.appVersion}. Re-verify artifact before publishing.`);
      } else {
        await ckcService.adminApi.createAppRelease(payload);
        onToast(`Created draft release v${payload.appVersion}. Verify artifact next.`);
      }
      resetForm();
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save release.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerify = async (id: string) => {
    setBusyId(id);
    try {
      const { release } = await ckcService.adminApi.verifyAppRelease(id);
      onToast(`Artifact verified for v${release.appVersion} (build ${release.nativeVersionCode}).`);
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePublish = async (id: string, targetStatus: 'preview' | 'published') => {
    setBusyId(id);
    try {
      const { release } = await ckcService.adminApi.publishAppRelease(id, targetStatus);
      onToast(
        `Release v${release.appVersion} published to ${release.distributionChannel} (${targetStatus}).`
      );
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (id: string) => {
    setBusyId(id);
    try {
      const { release } = await ckcService.adminApi.withdrawAppRelease(id);
      onToast(`Release v${release.appVersion} withdrawn.`);
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Withdraw failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRollback = async (id: string) => {
    setBusyId(id);
    try {
      const targetId = rollbackTargetByRelease[id] || null;
      const { release, restored } = await ckcService.adminApi.rollbackAppRelease(id, targetId);
      onToast(
        restored
          ? `Rolled back v${release.appVersion} and restored v${restored.appVersion}.`
          : `Marked v${release.appVersion} as rolled back.`
      );
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveMaintenance = async () => {
    setBusyId('maintenance');
    try {
      const res = await ckcService.adminApi.saveMobileMaintenance({
        enabled: maintEnabled,
        message: maintMessage,
      });
      onToast(
        res.maintenance.enabled
          ? 'Mobile maintenance lock ENABLED.'
          : 'Mobile maintenance lock disabled.'
      );
      await loadData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update maintenance setting.');
    } finally {
      setBusyId(null);
    }
  };

  const releases = data?.releases ?? [];
  const analytics = data?.analytics;

  return (
    <div className="space-y-6">
      {/* Header & Storage Diagnostic Banner */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-[#EAECF0] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-amber-700" />
              <h2 className="text-lg font-bold text-[#101828]">
                Mobile App Update Management
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#667085]">
              Super-Admin control plane for CKC Hybrid Updates (Expo EAS OTA + Signed APK + Play
              Store transitions, SHA-256 verification, staged rollout, and instant rollbacks).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F2F4F7]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
            <p className="text-[11px] uppercase tracking-wider text-[#667085]">Database Table</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#101828]">
              <Database className="h-3.5 w-3.5 text-amber-700" />
              {data?.schemaReady ? 'public.app_releases' : 'site_settings Fallback'}
            </p>
          </div>
          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
            <p className="text-[11px] uppercase tracking-wider text-[#667085]">Published Releases</p>
            <p className="mt-1 text-lg font-bold text-emerald-700">
              {analytics?.publishedReleases ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
            <p className="text-[11px] uppercase tracking-wider text-[#667085]">
              Downloads / OTA Applied
            </p>
            <p className="mt-1 text-lg font-bold text-[#101828]">
              {analytics?.byEvent?.download_started ?? 0} / {analytics?.byEvent?.ota_applied ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
            <p className="text-[11px] uppercase tracking-wider text-[#667085]">APK Object Store</p>
            <p className="mt-1 text-xs font-semibold text-[#344054]">
              {data?.r2Enabled ? 'Cloudflare R2 Bound' : 'Supabase Storage / HTTPS URL'}
            </p>
          </div>
        </div>

        {data && !data.schemaReady && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
            <strong>Schema Migration Pending Founder Approval:</strong> Currently storing release
            metadata safely in `site_settings` (`app_releases_registry_v1`). Apply
            `supabase/migrations/20261203_app_releases.sql` in Supabase SQL Editor when ready to
            switch to `public.app_releases`.
          </div>
        )}
      </div>

      {/* Mobile Maintenance Lock */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-[#EAECF0] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-700" />
            <h3 className="text-sm font-bold text-[#101828]">Mobile Maintenance Mode</h3>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-[#344054]">
            <input
              type="checkbox"
              checked={maintEnabled}
              onChange={(e) => setMaintEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[#EAECF0] bg-[#F9FAFB] accent-amber-400"
            />
            Lock Mobile App with Maintenance Overlay
          </label>
        </div>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={maintMessage}
            onChange={(e) => setMaintMessage(e.target.value)}
            placeholder="Message shown inside mobile app during maintenance"
            className="flex-1 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828] focus:border-amber-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleSaveMaintenance()}
            disabled={busyId === 'maintenance'}
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-black hover:bg-amber-300 disabled:opacity-50"
          >
            Save Maintenance State
          </button>
        </div>
      </div>

      {/* Create / Edit Release Form + Live Preview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => void handleSaveRelease(e)}
          className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] space-y-4 rounded-2xl border border-[#EAECF0] p-5 lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#101828]">
              <Plus className="h-4 w-4 text-amber-700" />
              {editingId ? 'Edit Draft Release' : 'Create New App Release'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#667085] hover:text-[#101828]"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Platform</span>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as AppReleasePlatform)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              >
                <option value="android">Android</option>
                <option value="ios">iOS</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Distribution Channel</span>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as AppReleaseChannel)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              >
                <option value="production">production</option>
                <option value="preview">preview</option>
                <option value="development">development</option>
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Update Mechanism</span>
              <select
                value={updateType}
                onChange={(e) => setUpdateType(e.target.value as AppReleaseUpdateType)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              >
                <option value="hybrid">Hybrid (OTA + Signed APK)</option>
                <option value="ota">Expo EAS OTA Only</option>
                <option value="apk">Signed APK Download</option>
                <option value="play_store">Google Play Store</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">App Version (Semver)</span>
              <input
                required
                value={appVersion}
                onChange={(e) => setAppVersion(e.target.value)}
                placeholder="1.0.2"
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Android Version Code</span>
              <input
                required
                type="number"
                min={1}
                value={nativeVersionCode}
                onChange={(e) => setNativeVersionCode(e.target.value)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Expo Runtime Version</span>
              <input
                required
                value={runtimeVersion}
                onChange={(e) => setRuntimeVersion(e.target.value)}
                placeholder="1.0.2"
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">EAS OTA Update ID (for OTA / Hybrid)</span>
              <input
                value={otaUpdateId}
                onChange={(e) => setOtaUpdateId(e.target.value)}
                placeholder="EAS update UUID or group slug"
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Play Store URL (Optional)</span>
              <input
                value={playStoreUrl}
                onChange={(e) => setPlayStoreUrl(e.target.value)}
                placeholder="https://play.google.com/store/apps/details?id=in.chessknightclub.app"
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
          </div>

          {/* Signed APK Artifact URL + Direct Upload */}
          <div className="space-y-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#344054]">
                Signed APK Artifact (HTTPS + SHA-256)
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-400/20">
                <CloudUpload className="h-3.5 w-3.5" />
                {uploadingApk ? 'Uploading & Hashing...' : 'Upload APK (<= 50 MB)'}
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  onChange={(e) => void handleApkUpload(e)}
                  disabled={uploadingApk}
                  className="hidden"
                />
              </label>
            </div>
            <input
              value={apkDownloadUrl}
              onChange={(e) => setApkDownloadUrl(e.target.value)}
              placeholder="https://releases.chessknightclub.in/android/ckc-v1.0.2.apk"
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={apkChecksumSha256}
                onChange={(e) => setApkChecksumSha256(e.target.value)}
                placeholder="64-char SHA-256 hex checksum"
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono text-[11px] text-[#101828]"
              />
              <input
                type="number"
                value={downloadSizeBytes}
                onChange={(e) => setDownloadSizeBytes(e.target.value)}
                placeholder="Size in bytes (auto-detected on Verify)"
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Min Version</span>
              <input
                value={minSupportedVersion}
                onChange={(e) => setMinSupportedVersion(e.target.value)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Min Code</span>
              <input
                type="number"
                min={1}
                value={minSupportedVersionCode}
                onChange={(e) => setMinSupportedVersionCode(e.target.value)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#667085]">Rollout %</span>
              <input
                type="number"
                min={0}
                max={100}
                value={rolloutPercentage}
                onChange={(e) => setRolloutPercentage(e.target.value)}
                className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </label>
            <label className="flex items-end gap-2 pb-2 text-xs font-semibold text-[#344054]">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-400"
              />
              Mandatory Update
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-[#667085]">What&apos;s New / Release Notes</span>
            <textarea
              rows={3}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="- Improved live Swiss round refresh&#10;- Added instant APK checksum verification"
              className="w-full rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </label>

          <button
            type="submit"
            disabled={busyId === 'form'}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            <Rocket className="h-3.5 w-3.5" />
            {editingId ? 'Save Release Changes' : 'Create Draft Release'}
          </button>
        </form>

        {/* Live Update Modal Preview */}
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-col justify-between rounded-2xl border border-amber-400/30 bg-gradient-to-b from-zinc-900/90 to-black p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-700">
              <Eye className="h-3.5 w-3.5" />
              Mobile Prompt Preview
            </div>
            <div className="mt-4 rounded-2xl border border-amber-400/40 bg-[#F9FAFB] p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-700">
                {(previewRelease?.isMandatory ?? isMandatory)
                  ? 'Mandatory Upgrade'
                  : 'Update Available'}
              </p>
              <h4 className="mt-1 text-base font-bold text-[#101828]">
                Chess Knight Club v{previewRelease?.appVersion ?? appVersion}
              </h4>
              <p className="mt-0.5 text-[11px] text-[#667085]">
                Channel: {previewRelease?.distributionChannel ?? channel} • Size:{' '}
                {formatBytesLabel(
                  previewRelease?.downloadSizeBytes ??
                    (downloadSizeBytes ? Number(downloadSizeBytes) : null)
                )}
              </p>
              <div className="mt-3 whitespace-pre-line rounded-xl bg-[#F9FAFB] p-3 text-xs text-[#344054]">
                {(previewRelease?.releaseNotes ?? releaseNotes) ||
                  'Release notes will appear here when published.'}
              </div>
              <div className="mt-4 space-y-2">
                <div className="rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 py-2 text-center text-xs font-bold text-black">
                  Update Now
                </div>
                {!(previewRelease?.isMandatory ?? isMandatory) && (
                  <div className="rounded-xl border border-[#EAECF0] py-2 text-center text-xs font-semibold text-[#475467]">
                    Remind Me Later
                  </div>
                )}
              </div>
            </div>
          </div>
          {previewRelease && (
            <button
              type="button"
              onClick={() => setPreviewRelease(null)}
              className="mt-3 text-xs text-[#667085] hover:text-[#101828]"
            >
              Reset preview to form draft
            </button>
          )}
        </div>
      </div>

      {/* Release Registry & Publish / Rollback Controls */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-[#EAECF0] p-5">
        <h3 className="text-sm font-bold text-[#101828]">Release History &amp; Lifecycle Controls</h3>
        <div className="mt-4 space-y-3">
          {releases.length === 0 ? (
            <p className="text-xs text-[#667085]">
              No releases created yet. Create a draft above or publish via CI (`release.yml`).
            </p>
          ) : (
            releases.map((rel) => {
              const verified = Boolean(rel.verifiedAt);
              const priorVerified = releases.filter(
                (other) =>
                  other.id !== rel.id &&
                  other.platform === rel.platform &&
                  other.distributionChannel === rel.distributionChannel &&
                  Boolean(other.verifiedAt)
              );
              return (
                <div
                  key={rel.id}
                  className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#101828]">
                        v{rel.appVersion} (Build {rel.nativeVersionCode})
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          STATUS_BADGES[rel.publicationStatus] ?? STATUS_BADGES.draft
                        }`}
                      >
                        {rel.publicationStatus}
                      </span>
                      <span className="rounded-full border border-[#EAECF0] px-2 py-0.5 text-[10px] text-[#475467]">
                        {rel.platform} / {rel.distributionChannel} / {rel.updateType}
                      </span>
                      <span className="rounded-full border border-[#EAECF0] px-2 py-0.5 text-[10px] text-[#475467]">
                        Rollout {rel.rolloutPercentage}%
                      </span>
                      {verified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Unverified Artifact
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#667085]">
                      Updated {new Date(rel.updatedAt).toLocaleString()}
                    </span>
                  </div>

                  {rel.releaseNotes && (
                    <p className="mt-2 whitespace-pre-line text-[#475467]">{rel.releaseNotes}</p>
                  )}

                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#667085]">
                    <span>Runtime: {rel.runtimeVersion}</span>
                    {rel.otaUpdateId && <span>OTA ID: {rel.otaUpdateId}</span>}
                    {rel.apkDownloadUrl && <span>Size: {formatBytesLabel(rel.downloadSizeBytes)}</span>}
                    {rel.apkChecksumSha256 && (
                      <span className="font-mono">
                        SHA256: {rel.apkChecksumSha256.slice(0, 14)}...
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewRelease(rel)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#EAECF0] px-2.5 py-1.5 text-[11px] font-semibold text-[#344054] hover:bg-[#F2F4F7]"
                    >
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(rel)}
                      className="rounded-lg border border-[#EAECF0] px-2.5 py-1.5 text-[11px] font-semibold text-[#344054] hover:bg-[#F2F4F7]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rel.id}
                      onClick={() => void handleVerify(rel.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-400/20"
                    >
                      <ShieldCheck className="h-3 w-3" /> Verify Artifact
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rel.id || !verified}
                      onClick={() => void handlePublish(rel.id, 'preview')}
                      className="rounded-lg border border-sky-400/40 bg-sky-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-400/20 disabled:opacity-40"
                    >
                      Publish Preview
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rel.id || !verified}
                      onClick={() => void handlePublish(rel.id, 'published')}
                      className="rounded-lg bg-emerald-400 px-2.5 py-1.5 text-[11px] font-bold text-black hover:bg-emerald-300 disabled:opacity-40"
                    >
                      Publish Live
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rel.id}
                      onClick={() => void handleWithdraw(rel.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-3 w-3" /> Withdraw
                    </button>

                    {priorVerified.length > 0 && (
                      <div className="ml-auto flex items-center gap-1.5">
                        <select
                          value={rollbackTargetByRelease[rel.id] ?? priorVerified[0]?.id ?? ''}
                          onChange={(e) =>
                            setRollbackTargetByRelease((prev) => ({
                              ...prev,
                              [rel.id]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-[#D0D5DD] bg-white px-2 py-1 text-[11px] text-[#101828]"
                        >
                          {priorVerified.map((p) => (
                            <option key={p.id} value={p.id}>
                              Restore v{p.appVersion} (#{p.nativeVersionCode})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busyId === rel.id}
                          onClick={() => void handleRollback(rel.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <RotateCcw className="h-3 w-3" /> Rollback
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Update Check & Telemetry Feed */}
      {data && data.events.length > 0 && (
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl border border-[#EAECF0] p-5">
          <h3 className="text-sm font-bold text-[#101828]">Recent Device Update Telemetry</h3>
          <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs">
            {data.events.slice(0, 25).map((evt) => (
              <div
                key={evt.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2"
              >
                <span className="font-semibold text-[#101828]">
                  {evt.eventType} • v{evt.installedVersion} ({evt.installedVersionCode}) [
                  {evt.distributionChannel}]
                </span>
                <span className="text-[#667085]">
                  {evt.detail ? `${evt.detail} • ` : ''}
                  {new Date(evt.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
