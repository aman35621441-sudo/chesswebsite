import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { CkcLogo } from '../components/Logo';
import { SeoHead } from '../components/SeoHead';

interface PublicReleaseMeta {
  id: string;
  platform: 'android' | 'ios';
  distributionChannel: string;
  appVersion: string;
  nativeVersionCode: number;
  runtimeVersion: string;
  updateType: string;
  releaseNotes: string;
  apkDownloadUrl?: string | null;
  playStoreUrl?: string | null;
  apkChecksumSha256?: string | null;
  downloadSizeBytes?: number | null;
  minSupportedVersion?: string;
  isMandatory?: boolean;
  publishedAtIso?: string | null;
}

function formatBytes(bytes?: number | null): string {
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

export function DownloadAppPage() {
  const [release, setRelease] = useState<PublicReleaseMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedSha, setCopiedSha] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadRelease = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/app/releases/latest?platform=android&channel=production');
      if (res.ok) {
        const data = (await res.json()) as { release?: PublicReleaseMeta | null };
        setRelease(data.release ?? null);
      } else {
        setRelease(null);
      }
    } catch {
      setRelease(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRelease();
  }, []);

  const handleCopySha = async () => {
    if (!release?.apkChecksumSha256) return;
    try {
      await navigator.clipboard.writeText(release.apkChecksumSha256);
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts.
    }
  };

  const hasApk = Boolean(release?.apkDownloadUrl && release.apkDownloadUrl.startsWith('https://'));

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <SeoHead
        title="Download Chess Knight Club Official Android App (APK)"
        description="Download the official signed Chess Knight Club (CKC) Android APK for tournament registration, digital entry passes, live Swiss pairings, and club rankings."
        canonicalUrl="https://www.chessknightclub.in/download-app"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Download App', url: 'https://www.chessknightclub.in/download-app' },
        ]}
      />

      {/* Hero Card */}
      <div className="liquid-glass rounded-3xl border border-amber-400/25 p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CkcLogo size="lg" />
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                <Smartphone className="h-3.5 w-3.5" />
                Official Mobile App
              </span>
              <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                Chess Knight Club for Android
              </h1>
              <p className="mt-1 text-xs text-zinc-400 sm:text-sm">
                THINK. COMPETE. CONQUER. • Package ID:{' '}
                <code className="font-mono text-zinc-200">in.chessknightclub.app</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadRelease()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Build
          </button>
        </div>

        {/* Release Status */}
        <div className="mt-8 rounded-2xl border border-white/10 bg-black/50 p-5 sm:p-6">
          {loading ? (
            <p className="text-sm text-zinc-400">Checking latest published Android build...</p>
          ) : hasApk && release ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold text-white">
                      Version {release.appVersion}
                    </span>
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      Build {release.nativeVersionCode}
                    </span>
                    <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] text-zinc-300">
                      {formatBytes(release.downloadSizeBytes)}
                    </span>
                  </div>
                  {release.publishedAtIso && (
                    <p className="mt-1 text-xs text-zinc-400">
                      Published {new Date(release.publishedAtIso).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      • Android 7.0+ (API 24+)
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setSheetOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-6 py-3 text-sm font-bold text-black shadow-lg hover:brightness-105"
                  >
                    <Download className="h-4 w-4" />
                    Download App (v{release.appVersion})
                  </button>

                  {release.playStoreUrl && (
                    <a
                      href={release.playStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
                    >
                      Google Play
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>

              {release.releaseNotes && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    What&apos;s New in v{release.appVersion}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-200">
                    {release.releaseNotes}
                  </p>
                </div>
              )}

              {release.apkChecksumSha256 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-950/20 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      Verified SHA-256 Checksum
                    </p>
                    <p className="mt-1 truncate font-mono text-[11px] text-zinc-300">
                      {release.apkChecksumSha256}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySha()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    {copiedSha ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy SHA-256
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-base font-bold text-white">
                Official Android APK Build Publishing Soon
              </p>
              <p className="text-sm text-zinc-400">
                No verified production APK is currently published. Administrators can verify and
                publish the latest build from{' '}
                <strong className="text-zinc-200">Admin Panel -&gt; App Management</strong>, and it
                will appear here automatically.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Installation Instructions & Features */}
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <div className="liquid-glass rounded-2xl border border-white/10 p-5">
          <p className="font-mono text-xs font-bold text-amber-300">STEP 01</p>
          <h2 className="mt-1.5 text-base font-bold text-white">Download Signed APK</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Tap the download button above to fetch the verified{' '}
            <code className="text-zinc-200">in.chessknightclub.app</code> release directly over
            HTTPS.
          </p>
        </div>

        <div className="liquid-glass rounded-2xl border border-white/10 p-5">
          <p className="font-mono text-xs font-bold text-amber-300">STEP 02</p>
          <h2 className="mt-1.5 text-base font-bold text-white">Confirm OS Install</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Open the downloaded <code className="text-zinc-200">.apk</code> file and allow browser
            package installation if prompted by Android security settings.
          </p>
        </div>

        <div className="liquid-glass rounded-2xl border border-white/10 p-5">
          <p className="font-mono text-xs font-bold text-amber-300">STEP 03</p>
          <h2 className="mt-1.5 text-base font-bold text-white">Upgrade Seamlessly</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Already using an earlier CKC build? Newer releases install directly in place without
            logging you out or deleting local entry passes.
          </p>
        </div>
      </div>
      {sheetOpen && release && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center sm:p-4"
          onClick={() => setSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Download Chess Knight Club App"
        >
          <div
            className="w-full max-w-lg animate-in slide-in-from-bottom-8 rounded-t-3xl border border-white/15 bg-[#121318] p-6 text-white shadow-2xl duration-200 motion-reduce:animate-none sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-white/20 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <CkcLogo size="md" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Chess Knight Club App</h2>
                  <p className="text-xs text-zinc-400">
                    v{release.appVersion} • {formatBytes(release.downloadSizeBytes)} • Official Signed Release
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close download sheet"
                onClick={() => setSheetOpen(false)}
                className="rounded-full bg-white/10 p-2 text-zinc-300 hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-zinc-300">
              <p className="font-semibold text-white">Android Installation Steps</p>
              <ol className="mt-1.5 list-inside list-decimal space-y-1">
                <li>Tap <strong>Download APK</strong> below to fetch the signed production installer.</li>
                <li>Open the downloaded <code>.apk</code> file and allow <em>Install from this source</em> if prompted.</li>
                <li>Sign in with your CKC Player or Staff account.</li>
              </ol>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href={release.apkDownloadUrl!}
                download={`ChessKnightClub-v${release.appVersion}.apk`}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#C8A45D] px-6 py-3 text-sm font-bold text-black hover:bg-[#DFBE7D]"
              >
                <Download className="h-4 w-4" />
                Download APK ({formatBytes(release.downloadSizeBytes)})
              </a>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="rounded-full border border-white/20 px-4 py-3 text-xs font-semibold text-white hover:bg-white/10"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
