import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { CLUB_INFO } from '../data/clubData';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { ckcService } from '../services/ckcService';
import {
  ContactInquiryPayload,
  InquiryCategory,
  MailRouteTarget,
} from '../types/ckc';

interface ContactSectionProps {
  presetCategory?: InquiryCategory;
  presetMessage?: string;
}

const INQUIRY_CATEGORIES: InquiryCategory[] = [
  'General Inquiry',
  'Tournament Query',
  'CKC Academy Waitlist',
  'School / College Partnership',
  'Sponsorship',
];

function defaultMailboxForCategory(_category: InquiryCategory): MailRouteTarget {
  return CLUB_INFO.emails.business;
}

export const ContactSection: React.FC<ContactSectionProps> = ({
  presetCategory,
  presetMessage,
}) => {
  const { siteConfig } = useSiteConfig();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [category, setCategory] = useState<InquiryCategory>('General Inquiry');
  const [targetMailbox, setTargetMailbox] = useState<MailRouteTarget>(
    CLUB_INFO.emails.business
  );
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] =
    useState<ContactInquiryPayload | null>(null);
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);

  useEffect(() => {
    if (presetCategory) {
      setCategory(presetCategory);
      setTargetMailbox(defaultMailboxForCategory(presetCategory));
    }
    if (presetMessage) {
      setMessage(presetMessage);
    }
  }, [presetCategory, presetMessage]);

  const handleCategoryChange = (nextCategory: InquiryCategory) => {
    setCategory(nextCategory);
    setTargetMailbox(defaultMailboxForCategory(nextCategory));
  };

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) {
      nextErrors.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (phone.trim() && !/^[+\d\s()-]{7,18}$/.test(phone.trim())) {
      nextErrors.phone = 'Please enter a valid phone number or leave it blank.';
    }
    if (message.trim().length < 5) {
      nextErrors.message =
        'Please include at least 5 characters describing your inquiry.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      const saved = await ckcService.submitInquiry({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        organization: organization.trim(),
        category,
        targetMailbox,
        message: message.trim(),
      });
      setSubmittedRecord(saved);
      setShowSuccessPopup(true);
      setMessage('');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to save your message to CKC database.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="bg-transparent py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left: Monochrome Knight Showcase + Direct Mailboxes */}
          <div className="lg:col-span-5">
            <div className="liquid-glass-subtle overflow-hidden rounded-2xl p-2 shadow-2xl">
              <img
                src={siteConfig.images?.contactBannerUrl || '/images/playerid-bg.jpg'}
                alt="Chess Knight Club player showcase"
                loading="lazy"
                className="aspect-[16/10] w-full rounded-xl object-cover"
              />
            </div>

            <div className="mt-5 space-y-3">
              <div className="liquid-glass rounded-xl p-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                  <Mail className="h-3.5 w-3.5 text-white" />
                  <span>Business, Schools &amp; Sponsorships</span>
                </div>
                <a
                  href={`mailto:${CLUB_INFO.emails.business}`}
                  className="mt-1 block font-mono-id text-xs font-semibold text-white hover:text-zinc-300"
                >
                  {CLUB_INFO.emails.business}
                </a>
              </div>

              <div className="liquid-glass-subtle rounded-xl p-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                  <Mail className="h-3.5 w-3.5 text-white" />
                  <span>Player Support &amp; General Inquiries</span>
                </div>
                <a
                  href={`mailto:${CLUB_INFO.emails.general}`}
                  className="mt-1 block font-mono-id text-xs font-semibold text-white hover:text-zinc-300"
                >
                  {CLUB_INFO.emails.general}
                </a>
              </div>
            </div>
          </div>

          {/* Right: Frosted Monochrome Glass Contact Us Form */}
          <div className="lg:col-span-7">
            <div className="liquid-glass rounded-2xl p-6 shadow-2xl sm:p-8">
              <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                Contact <span className="text-zinc-300">Us</span>
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                Send a tournament question, Academy waitlist request, or institutional
                partnership inquiry directly to our club database.
              </p>

              <div className="mt-6">
                {submittedRecord ? (
                  <div className="liquid-glass-subtle space-y-4 rounded-xl border-white/25 p-6">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white" />
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">
                          Message Sent — Our Team Will Contact You Soon
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-200">
                          Your inquiry (Reference ID:{' '}
                          <span className="font-mono-id font-semibold text-white">
                            {submittedRecord.id}
                          </span>
                          ) has been saved to the Chess Knight Club database. Our team
                          will review it and contact you soon.
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-black/40 p-4 text-xs text-zinc-200">
                      <p>
                        <strong className="text-white">Category:</strong>{' '}
                        {submittedRecord.category}
                      </p>
                      <p className="mt-1">
                        <strong className="text-white">Contact Email:</strong>{' '}
                        {submittedRecord.email}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap border-t border-white/10 pt-2">
                        {submittedRecord.message}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSubmittedRecord(null)}
                      className="rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
                    >
                      Send Another Message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="contact-name"
                          className="block text-xs font-medium text-zinc-300"
                        >
                          Full Name *
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your full name"
                          className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                        {errors.name && (
                          <p className="mt-1 text-xs text-rose-400">{errors.name}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="contact-email"
                          className="block text-xs font-medium text-zinc-300"
                        >
                          Email Address *
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                        {errors.email && (
                          <p className="mt-1 text-xs text-rose-400">{errors.email}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="contact-phone"
                          className="block text-xs font-medium text-zinc-300"
                        >
                          Phone / WhatsApp (Optional)
                        </label>
                        <input
                          id="contact-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98XXXXXXXX"
                          className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                        {errors.phone && (
                          <p className="mt-1 text-xs text-rose-400">{errors.phone}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="contact-org"
                          className="block text-xs font-medium text-zinc-300"
                        >
                          School / College / Organization (Optional)
                        </label>
                        <input
                          id="contact-org"
                          type="text"
                          value={organization}
                          onChange={(e) => setOrganization(e.target.value)}
                          placeholder="If applicable"
                          className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="contact-category"
                          className="block text-xs font-medium text-zinc-300"
                        >
                          Inquiry Type
                        </label>
                        <select
                          id="contact-category"
                          value={category}
                          onChange={(e) =>
                            handleCategoryChange(e.target.value as InquiryCategory)
                          }
                          className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                        >
                          {INQUIRY_CATEGORIES.map((item) => (
                            <option
                              key={item}
                              value={item}
                              className="bg-zinc-950 text-white"
                            >
                              {item}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="contact-mailbox"
                          className="block text-xs font-medium text-zinc-300"
                        >
                          Department / Reference Email
                        </label>
                        <select
                          id="contact-mailbox"
                          value={targetMailbox}
                          onChange={(e) =>
                            setTargetMailbox(e.target.value as MailRouteTarget)
                          }
                          className="liquid-glass-input font-mono-id mt-1 w-full rounded-xl px-3.5 py-2.5 text-xs"
                        >
                          <option
                            value={CLUB_INFO.emails.business}
                            className="bg-zinc-950 text-white"
                          >
                            {CLUB_INFO.emails.business}
                          </option>
                          <option
                            value={CLUB_INFO.emails.general}
                            className="bg-zinc-950 text-white"
                          >
                            {CLUB_INFO.emails.general}
                          </option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="contact-message"
                        className="block text-xs font-medium text-zinc-300"
                      >
                        Message *
                      </label>
                      <textarea
                        id="contact-message"
                        rows={3}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Write your question, player category, academy interest, or partnership proposal..."
                        className="liquid-glass-input mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                      {errors.message && (
                        <p className="mt-1 text-xs text-rose-400">{errors.message}</p>
                      )}
                    </div>

                    {submitError && (
                      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-400">
                        {submitError}
                      </div>
                    )}

                    <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-full bg-white px-8 py-3 text-xs font-bold text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-colors hover:bg-zinc-200 disabled:opacity-60"
                      >
                        {submitting ? 'Sending...' : 'Submit'}
                      </button>
                      <p className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <ShieldCheck className="h-3.5 w-3.5 text-white" />
                        Saved directly to the Chess Knight Club database.
                      </p>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Pop-up Modal */}
      {showSuccessPopup && submittedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-success-title"
        >
          <div className="liquid-glass-modal relative w-full max-w-md rounded-3xl p-6 text-center text-white shadow-2xl">
            <button
              type="button"
              onClick={() => setShowSuccessPopup(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label="Close confirmation popup"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white">
              <CheckCircle2 className="h-7 w-7" />
            </div>

            <h3
              id="contact-success-title"
              className="mt-4 font-display text-xl font-bold text-white"
            >
              Message Sent Successfully
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-200">
              Thank you, <strong className="text-white">{submittedRecord.name}</strong>.
              Your message has been saved to the Chess Knight Club database and{' '}
              <strong className="text-white">our team will contact you soon</strong>.
            </p>
            <p className="font-mono-id mt-3 rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-[11px] text-zinc-300">
              Reference ID: {submittedRecord.id}
            </p>

            <button
              type="button"
              onClick={() => setShowSuccessPopup(false)}
              className="mt-5 w-full rounded-full bg-white py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-zinc-200"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
