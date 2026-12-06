import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, QrCode, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { CkcLogo } from '../components/Logo';
import { ckcService } from '../services/ckcService';

interface VerifyResult {
  status: 'verified' | 'invalid' | 'expired' | 'revoked';
  recordType?: string;
  documentId?: string;
  holderName?: string;
  tournamentName?: string;
  roleOrCategory?: string;
  issuedAt?: string;
  error?: string;
}

export const VerifyPortalPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';
  const [code, setCode] = useState(initialCode);
  const [docType, setDocType] = useState<'auto' | 'player' | 'certificate' | 'pass' | 'staff'>('auto');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);

  const runLookup = async (lookupCode: string, type = docType) => {
    const clean = lookupCode.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${ckcService.getApiBaseUrl()}/api/verify/lookup?code=${encodeURIComponent(clean)}&type=${encodeURIComponent(type)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json()) as VerifyResult;
      setResult(data);
    } catch {
      setResult({ status: 'invalid', error: 'Unable to reach verification server. Please retry.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      void runLookup(initialCode, 'auto');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setSearchParams({ code: code.trim() });
    void runLookup(code, docType);
  };

  const badgeTone =
    result?.status === 'verified'
      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
      : result?.status === 'revoked' || result?.status === 'expired'
        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
        : 'border-red-500/40 bg-red-500/15 text-red-300';

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-white/12 bg-[#14151A]/90 p-6 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="flex flex-col items-center text-center">
          <CkcLogo size="lg" />
          <p className="mt-3 font-mono-id text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A45D]">
            verify.chessknightclub.in
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Official CKC Verification Portal
          </h1>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-zinc-400">
            Authenticate CKC Player IDs, Tournament Certificates, Event Passes, Membership Cards, and Staff Credentials in real time.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {(
            [
              ['auto', 'All Records'],
              ['player', 'Player / Member ID'],
              ['certificate', 'Certificates'],
              ['pass', 'Event Passes'],
              ['staff', 'Staff IDs'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDocType(id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                docType === id
                  ? 'bg-[#C8A45D] text-black'
                  : 'border border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter CKC ID, Certificate Code, or Pass ID..."
              className="w-full rounded-2xl border border-white/15 bg-black/50 py-3 pl-10 pr-4 font-mono-id text-sm text-white placeholder:text-zinc-500 focus:border-[#C8A45D] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !code.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C8A45D] px-6 py-3 text-sm font-bold text-black transition hover:bg-[#DFBE7D] disabled:opacity-60"
          >
            <QrCode className="h-4 w-4" />
            {loading ? 'Verifying...' : 'Verify'}
          </button>
        </form>

        {result && (
          <div className={`mt-6 rounded-2xl border p-5 transition-all ${badgeTone}`}>
            <div className="flex items-center gap-3">
              {result.status === 'verified' ? (
                <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
              ) : result.status === 'revoked' || result.status === 'expired' ? (
                <ShieldAlert className="h-6 w-6 shrink-0 text-amber-400" />
              ) : (
                <XCircle className="h-6 w-6 shrink-0 text-red-400" />
              )}
              <div>
                <p className="text-sm font-extrabold uppercase tracking-wider">
                  {result.status === 'verified'
                    ? 'Verified Authentic Record'
                    : result.status === 'revoked'
                      ? 'Revoked / Cancelled'
                      : result.status === 'expired'
                        ? 'Expired Record'
                        : 'Invalid / Not Found'}
                </p>
                {result.recordType && (
                  <p className="text-xs opacity-80">{result.recordType}</p>
                )}
              </div>
            </div>

            {result.status !== 'invalid' ? (
              <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 text-xs sm:grid-cols-2">
                {result.documentId && (
                  <div>
                    <dt className="text-zinc-400">Document / ID</dt>
                    <dd className="font-mono-id font-bold text-white">{result.documentId}</dd>
                  </div>
                )}
                {result.holderName && (
                  <div>
                    <dt className="text-zinc-400">Holder Name</dt>
                    <dd className="font-semibold text-white">{result.holderName}</dd>
                  </div>
                )}
                {result.tournamentName && (
                  <div>
                    <dt className="text-zinc-400">Event / Program</dt>
                    <dd className="font-semibold text-white">{result.tournamentName}</dd>
                  </div>
                )}
                {result.roleOrCategory && (
                  <div>
                    <dt className="text-zinc-400">Category / Designation</dt>
                    <dd className="font-semibold text-white">{result.roleOrCategory}</dd>
                  </div>
                )}
                {result.issuedAt && (
                  <div>
                    <dt className="text-zinc-400">Issue Date</dt>
                    <dd className="text-white">
                      {new Date(result.issuedAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-3 text-xs text-red-200">
                {result.error || 'No matching verification record found in the CKC registry.'}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-[#54A388]" />
          <span>Protected against enumeration • Private player phone &amp; documents are never exposed.</span>
        </div>
      </div>
    </div>
  );
};
