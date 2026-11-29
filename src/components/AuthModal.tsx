import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileImage,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { CLUB_INFO } from '../data/clubData';
import { ckcService } from '../services/ckcService';
import { AuthSession } from '../types/ckc';
import { PasswordInput } from './PasswordInput';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: 'signin' | 'register' | 'forgot_step1' | 'forgot_step3';
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

type ModalMode =
  | 'signin'
  | 'register'
  | 'register_otp'
  | 'forgot_step1'
  | 'forgot_step2'
  | 'forgot_step3'
  | 'forgot_success';

const INDIAN_STATES_AND_UTS = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

function formatDobInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function isValidDobDdMmYyyy(dob: string): boolean {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dob.trim());
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1920 || year > 2025 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function formatAadhaarInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onAuthenticated,
}) => {
  // ── Core mode ─────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<ModalMode>(initialMode);

  // ── Registration form fields ───────────────────────────────────────────────
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [playerPhotoDataUrl, setPlayerPhotoDataUrl] = useState('');
  const [playerPhotoName, setPlayerPhotoName] = useState('');
  const [aadhaarPhotoDataUrl, setAadhaarPhotoDataUrl] = useState('');
  const [aadhaarPhotoName, setAadhaarPhotoName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [agreedToClubTerms, setAgreedToClubTerms] = useState(false);

  // ── Sign-in fields ─────────────────────────────────────────────────────────
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // ── Registration OTP (inline) ──────────────────────────────────────────────
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regOtp, setRegOtp] = useState('');
  const [emailVerifiedToken, setEmailVerifiedToken] = useState('');
  const [sendingRegOtp, setSendingRegOtp] = useState(false);
  const [verifyingRegOtp, setVerifyingRegOtp] = useState(false);
  const [regResendCooldown, setRegResendCooldown] = useState(0);

  // ── Forgot password ────────────────────────────────────────────────────────
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotResendCooldown, setForgotResendCooldown] = useState(0);

  // ── Shared state ───────────────────────────────────────────────────────────
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // ── Countdown timers ───────────────────────────────────────────────────────
  const regTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const forgotTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startRegCountdown = (secs: number) => {
    if (regTimerRef.current) clearInterval(regTimerRef.current);
    setRegResendCooldown(secs);
    regTimerRef.current = setInterval(() => {
      setRegResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(regTimerRef.current!);
          regTimerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const startForgotCountdown = (secs: number) => {
    if (forgotTimerRef.current) clearInterval(forgotTimerRef.current);
    setForgotResendCooldown(secs);
    forgotTimerRef.current = setInterval(() => {
      setForgotResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(forgotTimerRef.current!);
          forgotTimerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // ── Reset on open/mode change ──────────────────────────────────────────────
  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode, isOpen]);

  useEffect(() => {
    return () => {
      if (regTimerRef.current) clearInterval(regTimerRef.current);
      if (forgotTimerRef.current) clearInterval(forgotTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  // ── Photo handler ──────────────────────────────────────────────────────────
  const handlePhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'player' | 'aadhaar'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const maxBytes = 2.5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(
        `${kind === 'player' ? 'Player Photo' : 'Aadhaar Card Photo'} must be 2.5 MB or smaller.`
      );
      return;
    }
    const allowedPlayer = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const allowedAadhaar = [...allowedPlayer, 'application/pdf'];
    const allowed = kind === 'player' ? allowedPlayer : allowedAadhaar;
    if (!allowed.includes(file.type.toLowerCase())) {
      setError(
        kind === 'player'
          ? 'Player Photo must be JPG, PNG, or WEBP.'
          : 'Aadhaar Card upload must be JPG, PNG, WEBP, or PDF.'
      );
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (kind === 'player') {
        setPlayerPhotoDataUrl(dataUrl);
        setPlayerPhotoName(file.name);
      } else {
        setAadhaarPhotoDataUrl(dataUrl);
        setAadhaarPhotoName(file.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read file.');
    }
  };

  // ── SIGN IN ────────────────────────────────────────────────────────────────
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (loginIdentifier.trim().length < 2) {
      setError('Please enter your email or username.');
      return;
    }
    if (loginPassword.length < 6) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await ckcService.loginAccount({
        identifier: loginIdentifier.trim(),
        password: loginPassword,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to CKC backend service.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── REGISTER — Inline Send OTP ────────────────────────────────────────────
  const handleSendInlineRegOtp = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address first.');
      return;
    }
    setSendingRegOtp(true);
    try {
      const result = await ckcService.sendRegistrationOtp(cleanEmail);
      setRegOtpSent(true);
      setRegOtp('');
      setEmailVerifiedToken('');
      startRegCountdown(result.resendCooldownSeconds ?? 120);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setSendingRegOtp(false);
    }
  };

  // ── REGISTER — Inline Verify OTP ──────────────────────────────────────────
  const handleVerifyInlineRegOtp = async () => {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (regOtp.trim().length !== 6) {
      setError('Please enter the full 6-digit verification code.');
      return;
    }
    setVerifyingRegOtp(true);
    try {
      const verifyResult = await ckcService.verifyRegistrationOtp({
        email: cleanEmail,
        otp: regOtp.trim(),
      });
      setEmailVerifiedToken(verifyResult.verificationToken);
      setRegOtpSent(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect verification code.');
    } finally {
      setVerifyingRegOtp(false);
    }
  };

  // ── REGISTER — Final Form Submit ──────────────────────────────────────────
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (firstName.trim().length < 2 || lastName.trim().length < 1) {
      setError('Please enter both First Name and Last Name.');
      return;
    }
    if (fatherName.trim().length < 2 || motherName.trim().length < 2) {
      setError("Please enter both Father's Name and Mother's Name.");
      return;
    }
    if (!isValidDobDdMmYyyy(dateOfBirth)) {
      setError('Please enter a valid Date of Birth in DD/MM/YYYY format.');
      return;
    }
    const aadhaarDigits = aadhaarInput.replace(/\D/g, '');
    if (!/^\d{12}$/.test(aadhaarDigits)) {
      setError('Aadhaar Card Number must be exactly 12 digits.');
      return;
    }
    if (district.trim().length < 2 || !stateName.trim()) {
      setError('Please enter your District and select your State.');
      return;
    }
    if (address.trim().length < 8) {
      setError('Please enter your complete residential Address.');
      return;
    }
    if (!playerPhotoDataUrl) {
      setError('Please upload your Player Photo.');
      return;
    }
    if (!aadhaarPhotoDataUrl) {
      setError('Please upload your Aadhaar Card Photo.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!emailVerifiedToken) {
      setError('Please verify your email address using Send OTP before registering.');
      return;
    }
    if (!/^[+\d\s()-]{10,16}$/.test(phone.trim())) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!agreedToClubTerms) {
      setError(
        'Please tick the agreement box confirming you agree with Chess Knight Club agreement and their decisions.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const session = await ckcService.registerAccount({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fatherName: fatherName.trim(),
        motherName: motherName.trim(),
        dateOfBirth: dateOfBirth.trim(),
        aadhaarNumber: aadhaarDigits,
        district: district.trim(),
        state: stateName.trim(),
        address: address.trim(),
        playerPhotoDataUrl,
        aadhaarPhotoDataUrl,
        email: email.trim(),
        phone: phone.trim(),
        password,
        agreedToClubTerms,
        emailVerificationToken: emailVerifiedToken,
      });
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── FORGOT PASSWORD — Step 1: send OTP ────────────────────────────────────
  const handleForgotSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await ckcService.sendPasswordResetOtp(forgotEmail.trim().toLowerCase());
      startForgotCountdown(result.resendCooldownSeconds ?? 120);
      setForgotOtp('');
      setMode('forgot_step2');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── FORGOT PASSWORD — Resend OTP ───────────────────────────────────────────
  const handleForgotResendOtp = async () => {
    if (forgotResendCooldown > 0) return;
    setError('');
    setSubmitting(true);
    try {
      const result = await ckcService.sendPasswordResetOtp(forgotEmail.trim().toLowerCase());
      startForgotCountdown(result.resendCooldownSeconds ?? 120);
      setForgotOtp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── FORGOT PASSWORD — Step 2: verify OTP ──────────────────────────────────
  const handleForgotVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (forgotOtp.trim().length !== 6) {
      setError('Please enter the 6-digit reset code.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await ckcService.verifyPasswordResetOtp({
        email: forgotEmail.trim().toLowerCase(),
        otp: forgotOtp.trim(),
      });
      setForgotResetToken(result.resetToken);
      setMode('forgot_step3');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── FORGOT PASSWORD — Step 3: set new password ────────────────────────────
  const handleForgotResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (forgotNewPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await ckcService.resetPasswordWithOtp({
        email: forgotEmail.trim().toLowerCase(),
        resetToken: forgotResetToken,
        newPassword: forgotNewPassword,
      });
      setMode('forgot_success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Helpers ────────────────────────────────────────────────────────────────
  const isForgotMode = mode.startsWith('forgot');
  const showTabBar = !isForgotMode && mode !== 'register_otp';

  // ── OTP input box renderer ─────────────────────────────────────────────────
  const renderOtpInput = (
    value: string,
    onChange: (v: string) => void,
    label: string
  ) => (
    <div>
      <label className="block text-xs font-semibold text-zinc-200">{label}</label>
      <input
        type="text"
        inputMode="numeric"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="••••••"
        className="liquid-glass-input font-mono-id mt-1 w-full rounded-xl px-3.5 py-3 text-center text-2xl tracking-[0.5em]"
        autoFocus
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className={`liquid-glass-modal relative my-6 w-full rounded-3xl p-6 text-white sm:p-8 ${
          mode === 'register' ? 'max-w-2xl' : 'max-w-md'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Close authentication modal"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <p className="text-center font-mono-id text-[10px] font-semibold uppercase tracking-[0.24em] text-zinc-400">
          Chess Knight Club ♘
        </p>

        {/* Tab bar — only for signin / register */}
        {showTabBar && (
          <div
            id="auth-modal-title"
            className="mt-3 flex items-center justify-center gap-8 border-b border-white/10 pb-3"
          >
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(''); }}
              className={`relative pb-1 font-display text-2xl font-bold tracking-tight transition-colors ${
                mode === 'signin' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Sign In
              {mode === 'signin' && (
                <span className="mx-auto mt-1.5 block h-0.5 w-12 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`relative pb-1 font-display text-2xl font-bold tracking-tight transition-colors ${
                mode === 'register' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Register
              {mode === 'register' && (
                <span className="mx-auto mt-1.5 block h-0.5 w-12 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]" />
              )}
            </button>
          </div>
        )}

        {/* Forgot / OTP header */}
        {(isForgotMode || mode === 'register_otp') && (
          <div id="auth-modal-title" className="mt-3 border-b border-white/10 pb-3">
            <button
              type="button"
              onClick={() => {
                if (mode === 'register_otp') { setMode('register'); setError(''); }
                else if (mode === 'forgot_step2') { setMode('forgot_step1'); setError(''); }
                else if (mode === 'forgot_step3') { setMode('forgot_step2'); setError(''); }
                else { setMode('signin'); setError(''); }
              }}
              className="mb-2 flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {mode === 'register_otp' ? 'Back to Form' : 'Back'}
            </button>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              {mode === 'register_otp' && 'Verify Your Email'}
              {mode === 'forgot_step1' && 'Reset Password'}
              {mode === 'forgot_step2' && 'Enter Reset Code'}
              {mode === 'forgot_step3' && 'Set New Password'}
              {mode === 'forgot_success' && 'Password Reset!'}
            </h2>
          </div>
        )}

        {/* Info banner */}
        <div className="liquid-glass-subtle mt-4 flex items-start gap-2.5 rounded-2xl p-3 text-xs leading-relaxed text-zinc-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-white" />
          <span>
            {mode === 'register' && (
              <>
                Complete all player &amp; identity details below to receive your permanent
                backend-issued CKC Player ID (format:{' '}
                <span className="font-mono-id font-semibold text-white">
                  {CLUB_INFO.playerIdExample}
                </span>
                ). Your email will be verified with a one-time code before registration is submitted.
              </>
            )}
            {mode === 'register_otp' && (
              <>
                A 6-digit verification code was sent to{' '}
                <strong className="text-white">{email}</strong>. Enter it below to confirm your
                email and complete your registration.
              </>
            )}
            {mode === 'signin' && (
              <>Sign in with your registered email or username and password to access your Chess Knight Club account.</>
            )}
            {mode === 'forgot_step1' && (
              <>Enter the email address linked to your CKC account. We&apos;ll send a 6-digit reset code.</>
            )}
            {mode === 'forgot_step2' && (
              <>
                A 6-digit reset code was sent to{' '}
                <strong className="text-white">{forgotEmail}</strong>. Enter it below. Code expires
                in 10 minutes.
              </>
            )}
            {mode === 'forgot_step3' && (
              <>Choose a new password for your account.</>
            )}
            {mode === 'forgot_success' && (
              <>Your password has been reset successfully. You can now sign in with your new password.</>
            )}
          </span>
        </div>

        {/* ── SIGN IN FORM ── */}
        {mode === 'signin' && (
          <form onSubmit={handleSignIn} className="mt-4 space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold text-zinc-200">Email or Username *</label>
              <input
                type="text"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                placeholder="Enter your email or username"
                autoComplete="username"
                className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-200">Password *</label>
              <PasswordInput
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                wrapperClassName="mt-1"
                className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => { setForgotEmail(''); setError(''); setMode('forgot_step1'); }}
                className="mt-1.5 text-[11px] text-zinc-400 underline-offset-2 hover:text-white hover:underline"
              >
                Forgot your password?
              </button>
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full border border-white/40 bg-white/95 py-3 text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-all hover:bg-white disabled:opacity-60"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        )}

        {/* ── REGISTER FORM ── */}
        {mode === 'register' && (
          <form
            onSubmit={handleRegisterSubmit}
            className="mt-4 max-h-[65vh] space-y-4 overflow-y-auto pr-1"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">First Name *</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="First name"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">Last Name *</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">Father&apos;s Name *</label>
                <input
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Father's full name"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">Mother&apos;s Name *</label>
                <input
                  type="text"
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder="Mother's full name"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Date of Birth (DD/MM/YYYY) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(formatDobInput(e.target.value))}
                  placeholder="DD/MM/YYYY"
                  className="liquid-glass-input font-mono-id mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Aadhaar Card Number (12 Digits) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={14}
                  value={aadhaarInput}
                  onChange={(e) => setAadhaarInput(formatAadhaarInput(e.target.value))}
                  placeholder="XXXX XXXX XXXX"
                  className="liquid-glass-input font-mono-id mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">District *</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Enter district"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-200">State / UT *</label>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="" className="bg-zinc-950 text-white">Select State / UT</option>
                  {INDIAN_STATES_AND_UTS.map((st) => (
                    <option key={st} value={st} className="bg-zinc-950 text-white">{st}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-200">Address *</label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House/Flat No., Street, Area, PIN Code"
                className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {/* Photo uploads */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="liquid-glass-subtle rounded-xl border border-dashed border-white/25 p-3">
                <label className="block text-xs font-semibold text-white">Player Photo Upload *</label>
                <p className="mt-0.5 text-[11px] text-zinc-400">Passport-style JPG/PNG/WEBP (max 2.5 MB)</p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:border-white/50 hover:bg-white/15">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{playerPhotoDataUrl ? 'Change Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handlePhotoSelect(e, 'player')}
                    className="hidden"
                  />
                </label>
                {playerPhotoDataUrl && (
                  <div className="mt-2 flex items-center gap-2">
                    <img src={playerPhotoDataUrl} alt="Player preview" className="h-10 w-10 rounded border border-white/25 object-cover" />
                    <span className="truncate text-[11px] font-medium text-white">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />{playerPhotoName}
                    </span>
                  </div>
                )}
              </div>

              <div className="liquid-glass-subtle rounded-xl border border-dashed border-white/25 p-3">
                <label className="block text-xs font-semibold text-white">Aadhaar Card Photo Upload *</label>
                <p className="mt-0.5 text-[11px] text-zinc-400">Clear front/masked image or PDF (max 2.5 MB)</p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:border-white/50 hover:bg-white/15">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{aadhaarPhotoDataUrl ? 'Change Aadhaar' : 'Upload Aadhaar'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => void handlePhotoSelect(e, 'aadhaar')}
                    className="hidden"
                  />
                </label>
                {aadhaarPhotoDataUrl && (
                  <div className="mt-2 flex items-center gap-2">
                    {aadhaarPhotoDataUrl.startsWith('data:image/') ? (
                      <img src={aadhaarPhotoDataUrl} alt="Aadhaar preview" className="h-10 w-14 rounded border border-white/25 object-cover" />
                    ) : (
                      <FileImage className="h-7 w-7 text-white" />
                    )}
                    <span className="truncate text-[11px] font-medium text-white">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />{aadhaarPhotoName}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-200">
                  Email Address * {emailVerifiedToken && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Verified
                    </span>
                  )}
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="email"
                    value={email}
                    disabled={Boolean(emailVerifiedToken)}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (regOtpSent) setRegOtpSent(false);
                      if (emailVerifiedToken) setEmailVerifiedToken('');
                    }}
                    placeholder="player@example.com"
                    className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm disabled:opacity-70"
                  />
                  {emailVerifiedToken ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEmailVerifiedToken('');
                        setRegOtpSent(false);
                        setRegOtp('');
                      }}
                      className="shrink-0 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                    >
                      Change
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={sendingRegOtp || regResendCooldown > 0}
                      onClick={() => void handleSendInlineRegOtp()}
                      className="shrink-0 rounded-xl border border-white/35 bg-white/95 px-4 py-2 text-xs font-bold text-black transition-all hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sendingRegOtp
                        ? 'Sending...'
                        : regResendCooldown > 0
                          ? `Resend ${formatCountdown(regResendCooldown)}`
                          : regOtpSent
                            ? 'Resend OTP'
                            : 'Send OTP'}
                    </button>
                  )}
                </div>
              </div>

              {regOtpSent && !emailVerifiedToken && (
                <div className="liquid-glass-subtle rounded-xl border border-white/20 p-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
                    <span className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-white" />
                      OTP sent to <strong className="text-white">{email}</strong>
                    </span>
                    {regResendCooldown > 0 && (
                      <span className="font-mono-id text-zinc-400">
                        Resend in {formatCountdown(regResendCooldown)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={regOtp}
                      onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="liquid-glass-input font-mono-id w-full rounded-xl px-3.5 py-2 text-center text-base tracking-[0.35em]"
                    />
                    <button
                      type="button"
                      disabled={verifyingRegOtp || regOtp.length !== 6}
                      onClick={() => void handleVerifyInlineRegOtp()}
                      className="shrink-0 rounded-xl border border-white/40 bg-white/95 px-5 py-2 text-xs font-bold uppercase tracking-wider text-black transition-all hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {verifyingRegOtp ? 'Verifying...' : 'Verify'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-200">Phone Number *</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-200">Account Password * (min 8 characters)</label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                wrapperClassName="mt-1"
                className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <label className="liquid-glass-subtle flex cursor-pointer items-start gap-2.5 rounded-xl p-3 text-xs leading-relaxed text-zinc-200">
              <input
                type="checkbox"
                checked={agreedToClubTerms}
                onChange={(e) => setAgreedToClubTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-white"
              />
              <span>
                I agree with <strong className="text-white">Chess Knight Club</strong>{' '}agreement and their decisions.
              </span>
            </label>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full border border-white/40 bg-white/95 py-3 text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-all hover:bg-white disabled:opacity-60"
            >
              {submitting ? 'Submitting Registration...' : 'Register & Issue CKC Player ID'}
            </button>
          </form>
        )}

        {/* ── FORGOT PASSWORD STEP 1 — Enter email ── */}
        {mode === 'forgot_step1' && (
          <form onSubmit={handleForgotSendOtp} className="mt-4 space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold text-zinc-200">Registered Email *</label>
              <input
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="player@example.com"
                className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                autoFocus
              />
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full border border-white/40 bg-white/95 py-3 text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-all hover:bg-white disabled:opacity-60"
            >
              {submitting ? 'Sending Reset Code...' : 'Send Reset Code'}
            </button>
          </form>
        )}

        {/* ── FORGOT PASSWORD STEP 2 — Verify OTP ── */}
        {mode === 'forgot_step2' && (
          <form onSubmit={handleForgotVerifyOtp} className="mt-4 space-y-4" noValidate>
            <div className="flex items-center gap-2 rounded-xl bg-white/5 p-3 text-xs text-zinc-300">
              <KeyRound className="h-4 w-4 shrink-0 text-white" />
              <span>Reset code sent to <strong className="text-white">{forgotEmail}</strong></span>
            </div>

            {renderOtpInput(forgotOtp, setForgotOtp, 'Enter 6-Digit Reset Code *')}

            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">
                {forgotResendCooldown > 0
                  ? `Resend in ${formatCountdown(forgotResendCooldown)}`
                  : 'Didn\'t receive a code?'}
              </span>
              <button
                type="button"
                disabled={forgotResendCooldown > 0 || submitting}
                onClick={() => void handleForgotResendOtp()}
                className="flex items-center gap-1 text-xs font-semibold text-white underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" /> Resend Code
              </button>
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting || forgotOtp.length !== 6}
              className="w-full rounded-full border border-white/40 bg-white/95 py-3 text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-all hover:bg-white disabled:opacity-60"
            >
              {submitting ? 'Verifying Code...' : 'Verify Code'}
            </button>
          </form>
        )}

        {/* ── FORGOT PASSWORD STEP 3 — Set new password ── */}
        {mode === 'forgot_step3' && (
          <form onSubmit={handleForgotResetPassword} className="mt-4 space-y-4" noValidate>
            <div>
              <label className="block text-xs font-semibold text-zinc-200">New Password * (min 8 characters)</label>
              <PasswordInput
                value={forgotNewPassword}
                onChange={(e) => setForgotNewPassword(e.target.value)}
                placeholder="Enter new password"
                autoComplete="new-password"
                wrapperClassName="mt-1"
                className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-200">Confirm New Password *</label>
              <PasswordInput
                value={forgotConfirmPassword}
                onChange={(e) => setForgotConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                autoComplete="new-password"
                wrapperClassName="mt-1"
                className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full border border-white/40 bg-white/95 py-3 text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-all hover:bg-white disabled:opacity-60"
            >
              {submitting ? 'Resetting Password...' : 'Reset Password'}
            </button>
          </form>
        )}

        {/* ── FORGOT PASSWORD SUCCESS ── */}
        {mode === 'forgot_success' && (
          <div className="mt-6 space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-white/10">
              <CheckCircle2 className="h-7 w-7 text-white" />
            </div>
            <p className="text-sm text-zinc-200">
              Password reset successfully! You can now sign in with your new password.
            </p>
            <button
              type="button"
              onClick={() => { setMode('signin'); setError(''); setForgotNewPassword(''); setForgotConfirmPassword(''); }}
              className="w-full rounded-full border border-white/40 bg-white/95 py-3 text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-all hover:bg-white"
            >
              Sign In Now
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
