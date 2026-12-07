import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Globe,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEFAULT_SITE_IMAGES } from '../../data/cmsDefaults';
import { ckcService } from '../../services/ckcService';
import { AdminCmsStateResponse, SiteCmsConfig, SiteCmsImagesConfig } from '../../types/ckc';

interface AdminCmsViewProps {
  onPublishedChanged?: () => void;
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

type CmsSubTab = 'hero' | 'images' | 'about' | 'faqs_sponsors' | 'navigation_footer' | 'seo';

interface WebsiteImageSlotMeta {
  key: keyof SiteCmsImagesConfig;
  label: string;
  recommendedPx: string;
  minPx: string;
  aspectRatio: string;
  maxSize: string;
  whereUsed: string;
}

const WEBSITE_IMAGE_SLOTS: WebsiteImageSlotMeta[] = [
  {
    key: 'logoUrl',
    label: 'Official Club Logo',
    recommendedPx: '512 × 512 px',
    minPx: '256 × 256 px',
    aspectRatio: '1:1 (Square)',
    maxSize: '1 MB',
    whereUsed: 'Navbar, Footer, Landing Page, Admin Sidebar & Google Schema',
  },
  {
    key: 'heroBannerUrl',
    label: 'Hero Main Banner',
    recommendedPx: '1920 × 1080 px',
    minPx: '1280 × 720 px',
    aspectRatio: '16:9 (Widescreen)',
    maxSize: '3 MB',
    whereUsed: 'Homepage Hero & Landing Page Showcase',
  },
  {
    key: 'aboutImageUrl',
    label: 'About Section Feature Image',
    recommendedPx: '1000 × 1000 px',
    minPx: '600 × 600 px',
    aspectRatio: '1:1 (Square)',
    maxSize: '2 MB',
    whereUsed: 'About CKC Section Main Visual',
  },
  {
    key: 'aboutCard1Url',
    label: 'About Card 1 — Tournaments',
    recommendedPx: '800 × 800 px',
    minPx: '500 × 500 px',
    aspectRatio: '1:1 (Square)',
    maxSize: '2 MB',
    whereUsed: 'About Section Card 1 (Tournaments Showcase)',
  },
  {
    key: 'aboutCard2Url',
    label: 'About Card 2 — Academy',
    recommendedPx: '800 × 800 px',
    minPx: '500 × 500 px',
    aspectRatio: '1:1 (Square)',
    maxSize: '2 MB',
    whereUsed: 'About Section Card 2 (Academy & Training)',
  },
  {
    key: 'aboutCard3Url',
    label: 'About Card 3 — Player ID',
    recommendedPx: '800 × 800 px',
    minPx: '500 × 500 px',
    aspectRatio: '1:1 (Square)',
    maxSize: '2 MB',
    whereUsed: 'About Section Card 3 (CKC Player ID)',
  },
  {
    key: 'academyBannerUrl',
    label: 'Academy Section Banner',
    recommendedPx: '1280 × 800 px',
    minPx: '960 × 600 px',
    aspectRatio: '16:10 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'CKC Academy Waitlist & Programs Section',
  },
  {
    key: 'contactBannerUrl',
    label: 'Contact & Support Banner',
    recommendedPx: '1280 × 800 px',
    minPx: '960 × 600 px',
    aspectRatio: '16:10 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Contact Section Visual Card',
  },
  {
    key: 'defaultTournamentPosterUrl',
    label: 'Default Tournament Poster Fallback',
    recommendedPx: '1280 × 800 px',
    minPx: '960 × 600 px',
    aspectRatio: '16:10 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Shown on tournaments without a custom poster',
  },
  {
    key: 'ogImageUrl',
    label: 'Social Share / OpenGraph Preview',
    recommendedPx: '1200 × 630 px',
    minPx: '1200 × 630 px',
    aspectRatio: '1.91:1 (Social Card)',
    maxSize: '2 MB',
    whereUsed: 'WhatsApp, Twitter/X, Facebook & Google link previews',
  },
  {
    key: 'gallery1Url',
    label: 'Gallery Photo 1 — Main Arena',
    recommendedPx: '1200 × 800 px',
    minPx: '800 × 533 px',
    aspectRatio: '3:2 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Public Gallery Page (#1)',
  },
  {
    key: 'gallery2Url',
    label: 'Gallery Photo 2 — Championship Match',
    recommendedPx: '1200 × 800 px',
    minPx: '800 × 533 px',
    aspectRatio: '3:2 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Public Gallery Page (#2)',
  },
  {
    key: 'gallery3Url',
    label: 'Gallery Photo 3 — Coaching Sessions',
    recommendedPx: '1200 × 800 px',
    minPx: '800 × 533 px',
    aspectRatio: '3:2 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Public Gallery Page (#3)',
  },
  {
    key: 'gallery4Url',
    label: 'Gallery Photo 4 — Trophy & Gold Edition',
    recommendedPx: '1200 × 800 px',
    minPx: '800 × 533 px',
    aspectRatio: '3:2 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Public Gallery Page (#4)',
  },
  {
    key: 'gallery5Url',
    label: 'Gallery Photo 5 — Strategic Endgames',
    recommendedPx: '1200 × 800 px',
    minPx: '800 × 533 px',
    aspectRatio: '3:2 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Public Gallery Page (#5)',
  },
  {
    key: 'gallery6Url',
    label: 'Gallery Photo 6 — Editorial Showcase',
    recommendedPx: '1200 × 800 px',
    minPx: '800 × 533 px',
    aspectRatio: '3:2 (Landscape)',
    maxSize: '2.5 MB',
    whereUsed: 'Public Gallery Page (#6)',
  },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected banner image.'));
    reader.readAsDataURL(file);
  });
}

export const AdminCmsView: React.FC<AdminCmsViewProps> = ({
  onPublishedChanged,
  onToast,
  onError,
}) => {
  const [cmsState, setCmsState] = useState<AdminCmsStateResponse | null>(null);
  const [draft, setDraft] = useState<SiteCmsConfig | null>(null);
  const [heroBannerDataUrl, setHeroBannerDataUrl] = useState('');
  const [subTab, setSubTab] = useState<CmsSubTab>('hero');
  const [busy, setBusy] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [newSponsorName, setNewSponsorName] = useState('');
  const [newSponsorTier, setNewSponsorTier] = useState('Official Partner');
  const [newSponsorNote, setNewSponsorNote] = useState('');

  useEffect(() => {
    void ckcService.adminApi
      .getCmsState()
      .then((res) => {
        setCmsState(res);
        setDraft(res.draft);
      })
      .catch((err) => {
        onError(err instanceof Error ? err.message : 'Failed to load CMS settings.');
      });
  }, [onError]);

  if (!cmsState || !draft) {
    return (
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-8 text-center text-xs text-[#667085]">
        Loading Website Control Center draft &amp; published state...
      </div>
    );
  }

  const handleSaveDraft = async () => {
    setBusy(true);
    onError('');
    try {
      const updated = await ckcService.adminApi.saveCmsDraft({
        draft,
        heroBannerDataUrl: heroBannerDataUrl || undefined,
      });
      setCmsState(updated);
      setDraft(updated.draft);
      setHeroBannerDataUrl('');
      onToast('Saved website CMS draft.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save CMS draft.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    setBusy(true);
    onError('');
    try {
      // Save any pending edits in the form first, then publish atomically
      await ckcService.adminApi.saveCmsDraft({
        draft,
        heroBannerDataUrl: heroBannerDataUrl || undefined,
      });
      const published = await ckcService.adminApi.publishCmsSite();
      setCmsState(published);
      setDraft(published.draft);
      setHeroBannerDataUrl('');
      onPublishedChanged?.();
      onToast('Published CMS updates to the live public website!');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to publish CMS updates.');
    } finally {
      setBusy(false);
    }
  };

  const handleDiscard = async () => {
    if (!window.confirm('Discard all unpublished draft changes and revert to the live version?')) {
      return;
    }
    setBusy(true);
    onError('');
    try {
      const reverted = await ckcService.adminApi.discardCmsDraft();
      setCmsState(reverted);
      setDraft(reverted.draft);
      setHeroBannerDataUrl('');
      onToast('Discarded unpublished draft changes.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to discard draft.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Draft/Publish Controls */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl font-bold text-[#101828]">
              Website Control Center (CMS &amp; SEO)
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                cmsState.hasUnpublishedChanges
                  ? 'border-amber-400/40 bg-amber-50 text-amber-700'
                  : 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
              }`}
            >
              {cmsState.hasUnpublishedChanges ? 'Unpublished Draft Changes' : 'Live & Synced'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#667085]">
            Edit homepage copy, banners, navigation, FAQs, sponsors, and SEO metadata cleanly before publishing live.
            {cmsState.publishedAtIso
              ? ` Last published: ${new Date(cmsState.publishedAtIso).toLocaleString('en-IN')}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <Eye className="h-3.5 w-3.5" />
            View Live Site
          </a>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDiscard()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3.5 py-2 text-xs font-semibold text-[#475467] hover:border-[#D0D5DD] hover:text-[#101828] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Discard Draft
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveDraft()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F2F4F7] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            <Globe className="h-3.5 w-3.5" />
            Publish Live
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EAECF0] pb-3">
        {(
          [
            { id: 'hero', label: 'Hero, Banner & Marquee' },
            { id: 'images', label: `Website Images & Posters (${WEBSITE_IMAGE_SLOTS.length})` },
            { id: 'about', label: 'About & Section Visibility' },
            { id: 'faqs_sponsors', label: `FAQs (${draft.faqs.length}) & Sponsors (${draft.sponsors.length})` },
            { id: 'navigation_footer', label: 'Navigation, Branding & Footer' },
            { id: 'seo', label: 'SEO & Contact Info' },
          ] as { id: CmsSubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === tab.id
                ? 'bg-[#6D4AFF] text-white'
                : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#475467] hover:border-[#D0D5DD] hover:text-[#101828]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* HERO & MARQUEE */}
      {subTab === 'hero' && (
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-4 text-xs">
          <h4 className="font-display text-base font-bold text-[#101828]">
            Hero Section &amp; Homepage Banner
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#344054]">Top Eyebrow Badge</label>
              <input
                value={draft.hero.badgeText}
                onChange={(e) =>
                  setDraft({ ...draft, hero: { ...draft.hero, badgeText: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Headline Prefix</label>
              <input
                value={draft.hero.headlinePrefix}
                onChange={(e) =>
                  setDraft({ ...draft, hero: { ...draft.hero, headlinePrefix: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Headline Highlight</label>
              <input
                value={draft.hero.headlineHighlight}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    hero: { ...draft.hero, headlineHighlight: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Headline Suffix</label>
              <input
                value={draft.hero.headlineSuffix}
                onChange={(e) =>
                  setDraft({ ...draft, hero: { ...draft.hero, headlineSuffix: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#344054]">Hero Subtitle</label>
            <textarea
              rows={2}
              value={draft.hero.subtitle}
              onChange={(e) =>
                setDraft({ ...draft, hero: { ...draft.hero, subtitle: e.target.value } })
              }
              className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-semibold text-[#344054]">Primary CTA Label</label>
              <input
                value={draft.hero.primaryCtaLabel}
                onChange={(e) =>
                  setDraft({ ...draft, hero: { ...draft.hero, primaryCtaLabel: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Secondary CTA Label</label>
              <input
                value={draft.hero.secondaryCtaLabel}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    hero: { ...draft.hero, secondaryCtaLabel: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 mt-5">
              <input
                type="checkbox"
                checked={draft.hero.showCountdown}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    hero: { ...draft.hero, showCountdown: e.target.checked },
                  })
                }
              />
              <span>Show Tournament Countdown</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block font-semibold text-[#344054]">
                Upload New Hero Banner Image (JPG/PNG/WEBP max 3.5 MB)
              </label>
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#EAECF0] bg-[#F9FAFB] px-4 py-3 text-[#475467] hover:border-[#D0D5DD]">
                <Upload className="h-4 w-4" />
                <span>
                  {heroBannerDataUrl
                    ? 'New hero image ready to save & publish'
                    : `Current: ${draft.hero.bannerImageUrl}`}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await readFileAsDataUrl(file);
                      setHeroBannerDataUrl(dataUrl);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Failed to read image.');
                    }
                  }}
                />
              </label>
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">
                Scrolling Marquee Ticker Lines (one per line)
              </label>
              <textarea
                rows={4}
                value={draft.marquee.items.join('\n')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    marquee: {
                      items: e.target.value
                        .split('\n')
                        .map((l) => l.trim())
                        .filter(Boolean),
                    },
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[11px] text-[#101828]"
              />
            </div>
          </div>
        </div>
      )}

      {/* ABOUT & SECTION TOGGLES */}
      {subTab === 'about' && (
        <div className="grid gap-5 md:grid-cols-2 text-xs">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-3">
            <h4 className="font-display text-base font-bold text-[#101828]">About Section Copy</h4>
            <div>
              <label className="block font-semibold text-[#344054]">Eyebrow</label>
              <input
                value={draft.about.eyebrow}
                onChange={(e) =>
                  setDraft({ ...draft, about: { ...draft.about, eyebrow: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Title</label>
              <input
                value={draft.about.title}
                onChange={(e) =>
                  setDraft({ ...draft, about: { ...draft.about, title: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Lead Paragraph</label>
              <textarea
                rows={3}
                value={draft.about.leadParagraph}
                onChange={(e) =>
                  setDraft({ ...draft, about: { ...draft.about, leadParagraph: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Secondary Paragraph</label>
              <textarea
                rows={2}
                value={draft.about.secondaryParagraph}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    about: { ...draft.about, secondaryParagraph: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">CTA Label</label>
              <input
                value={draft.about.ctaLabel}
                onChange={(e) =>
                  setDraft({ ...draft, about: { ...draft.about, ctaLabel: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-3">
            <h4 className="font-display text-base font-bold text-[#101828]">
              Public Website Section Visibility
            </h4>
            <p className="text-[#667085]">
              Show or hide public landing page sections without modifying source code.
            </p>
            {(
              [
                { key: 'showAbout', label: 'About Chess Knight Club Section' },
                { key: 'showTournaments', label: 'Tournaments & Mind Masters Section' },
                { key: 'showAcademy', label: 'CKC Academy Waitlist Section' },
                { key: 'showPlayerId', label: 'Permanent CKC Player ID Verification' },
                { key: 'showAnnouncements', label: 'Club Announcements Feed' },
                { key: 'showFaqs', label: 'Frequently Asked Questions (FAQs)' },
                { key: 'showContact', label: 'Contact & Inquiry Form Section' },
              ] as Array<{ key: keyof SiteCmsConfig['sections']; label: string }>
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-4 py-3"
              >
                <span className="font-medium text-[#344054]">{item.label}</span>
                <input
                  type="checkbox"
                  checked={draft.sections[item.key]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      sections: { ...draft.sections, [item.key]: e.target.checked },
                    })
                  }
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* FAQS & SPONSORS */}
      {subTab === 'faqs_sponsors' && (
        <div className="grid gap-5 md:grid-cols-2 text-xs">
          {/* FAQs */}
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-4">
            <h4 className="font-display text-base font-bold text-[#101828]">
              Manage Public FAQs ({draft.faqs.length})
            </h4>
            <div className="space-y-2">
              {draft.faqs.map((faq) => (
                <div
                  key={faq.id}
                  className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#101828]">{faq.question}</p>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          faqs: draft.faqs.filter((f) => f.id !== faq.id),
                        })
                      }
                      className="rounded p-1 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-[#475467]">{faq.answer}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3.5 space-y-2">
              <p className="font-semibold text-[#101828]">Add New FAQ</p>
              <input
                placeholder="Question"
                value={newFaqQuestion}
                onChange={(e) => setNewFaqQuestion(e.target.value)}
                className="w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
              <textarea
                rows={2}
                placeholder="Answer"
                value={newFaqAnswer}
                onChange={(e) => setNewFaqAnswer(e.target.value)}
                className="w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newFaqQuestion.trim() || !newFaqAnswer.trim()) return;
                  setDraft({
                    ...draft,
                    faqs: [
                      ...draft.faqs,
                      {
                        id: `faq_${Date.now()}`,
                        question: newFaqQuestion.trim(),
                        answer: newFaqAnswer.trim(),
                      },
                    ],
                  });
                  setNewFaqQuestion('');
                  setNewFaqAnswer('');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#6D4AFF] px-3.5 py-1.5 font-bold text-[#101828] hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Add FAQ Item
              </button>
            </div>
          </div>

          {/* Club Sponsors */}
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-4">
            <h4 className="font-display text-base font-bold text-[#101828]">
              Official Club Sponsors &amp; Partners ({draft.sponsors.length})
            </h4>
            <div className="space-y-2">
              {draft.sponsors.map((sp, idx) => (
                <div
                  key={`${sp.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3.5 py-2.5"
                >
                  <div>
                    <p className="font-semibold text-[#101828]">{sp.name}</p>
                    <p className="text-[11px] text-[#667085]">
                      {sp.tier}
                      {sp.note ? ` • ${sp.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        sponsors: draft.sponsors.filter((_, i) => i !== idx),
                      })
                    }
                    className="rounded p-1 text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {draft.sponsors.length === 0 && (
                <p className="text-[#667085]">No club-wide sponsors added yet.</p>
              )}
            </div>
            <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3.5 space-y-2">
              <p className="font-semibold text-[#101828]">Add Sponsor / Partner</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Sponsor Name"
                  value={newSponsorName}
                  onChange={(e) => setNewSponsorName(e.target.value)}
                  className="rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
                <input
                  placeholder="Tier (e.g. Title Sponsor)"
                  value={newSponsorTier}
                  onChange={(e) => setNewSponsorTier(e.target.value)}
                  className="rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <input
                placeholder="Optional note / tagline"
                value={newSponsorNote}
                onChange={(e) => setNewSponsorNote(e.target.value)}
                className="w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSponsorName.trim()) return;
                  setDraft({
                    ...draft,
                    sponsors: [
                      ...draft.sponsors,
                      {
                        name: newSponsorName.trim(),
                        tier: newSponsorTier.trim() || 'Partner',
                        note: newSponsorNote.trim() || undefined,
                      },
                    ],
                  });
                  setNewSponsorName('');
                  setNewSponsorNote('');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#6D4AFF] px-3.5 py-1.5 font-bold text-[#101828] hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Sponsor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NAVIGATION & FOOTER */}
      {subTab === 'navigation_footer' && (
        <div className="grid gap-5 md:grid-cols-2 text-xs">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-3">
            <h4 className="font-display text-base font-bold text-[#101828]">Top Navigation Links</h4>
            {draft.navigation.map((item, idx) => (
              <div
                key={item.href}
                className="flex items-center gap-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5"
              >
                <input
                  type="checkbox"
                  checked={item.visible}
                  onChange={(e) => {
                    const next = [...draft.navigation];
                    next[idx] = { ...item, visible: e.target.checked };
                    setDraft({ ...draft, navigation: next });
                  }}
                />
                <input
                  value={item.label}
                  onChange={(e) => {
                    const next = [...draft.navigation];
                    next[idx] = { ...item, label: e.target.value };
                    setDraft({ ...draft, navigation: next });
                  }}
                  className="flex-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1.5 text-[#101828]"
                />
                <span className="font-mono-id text-[10px] text-[#667085]">{item.href}</span>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-3">
            <h4 className="font-display text-base font-bold text-[#101828]">Footer Content</h4>
            <div>
              <label className="block font-semibold text-[#344054]">Footer Description</label>
              <textarea
                rows={3}
                value={draft.footer.description}
                onChange={(e) =>
                  setDraft({ ...draft, footer: { ...draft.footer, description: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Copyright Line</label>
              <input
                value={draft.footer.copyrightText}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    footer: { ...draft.footer, copyrightText: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>
        </div>
      )}

      {/* SEO & CONTACT */}
      {subTab === 'seo' && (
        <div className="grid gap-5 md:grid-cols-2 text-xs">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#101828]" />
              <h4 className="font-display text-base font-bold text-[#101828]">SEO Metadata</h4>
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Page Meta Title</label>
              <input
                value={draft.seo.metaTitle}
                onChange={(e) =>
                  setDraft({ ...draft, seo: { ...draft.seo, metaTitle: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Meta Description</label>
              <textarea
                rows={3}
                value={draft.seo.metaDescription}
                onChange={(e) =>
                  setDraft({ ...draft, seo: { ...draft.seo, metaDescription: e.target.value } })
                }
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#101828]" />
              <h4 className="font-display text-base font-bold text-[#101828]">
                Branding &amp; Public Contact Channels
              </h4>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#344054]">Club Name</label>
                <input
                  value={draft.branding.clubName}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, clubName: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Tagline</label>
                <input
                  value={draft.branding.tagline}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, tagline: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Business Email</label>
                <input
                  value={draft.branding.businessEmail}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, businessEmail: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Support Email</label>
                <input
                  value={draft.branding.supportEmail}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      branding: { ...draft.branding, supportEmail: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-[#344054]">Public Phone (Optional)</label>
              <input
                value={draft.branding.phone}
                onChange={(e) =>
                  setDraft({ ...draft, branding: { ...draft.branding, phone: e.target.value } })
                }
                placeholder="+91 ..."
                className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>
          </div>
        </div>
      )}

      {/* WEBSITE IMAGES & POSTERS */}
      {subTab === 'images' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-base font-bold text-[#101828] flex items-center gap-2">
                  <ImageIcon className="h-4 w-4" /> Website Images &amp; Posters Manager
                </h4>
                <p className="mt-1 text-[#475467]">
                  Edit or upload any image across Chess Knight Club in full color. Each slot displays the exact required
                  dimensions in <span className="font-semibold text-[#101828]">px</span>, aspect ratio, and max file size
                  (JPG, PNG, or WebP). Click <span className="font-semibold text-[#101828]">Publish Live</span> above when finished.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {WEBSITE_IMAGE_SLOTS.map((slot) => {
              const imagesMap: SiteCmsImagesConfig = {
                ...DEFAULT_SITE_IMAGES,
                ...(draft.images ?? {}),
              };
              const currentUrl =
                slot.key === 'heroBannerUrl'
                  ? draft.hero.bannerImageUrl || imagesMap.heroBannerUrl
                  : imagesMap[slot.key];
              const isUploading = uploadingSlot === slot.key;

              const updateSlotUrl = (nextUrl: string) => {
                setDraft((prev) => {
                  if (!prev) return prev;
                  const nextImages: SiteCmsImagesConfig = {
                    ...DEFAULT_SITE_IMAGES,
                    ...(prev.images ?? {}),
                    [slot.key]: nextUrl,
                  };
                  return {
                    ...prev,
                    images: nextImages,
                    ...(slot.key === 'heroBannerUrl'
                      ? { hero: { ...prev.hero, bannerImageUrl: nextUrl } }
                      : {}),
                  };
                });
              };

              return (
                <div key={slot.key} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h5 className="font-display text-sm font-bold text-[#101828]">{slot.label}</h5>
                      <p className="text-[11px] text-[#667085]">{slot.whereUsed}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateSlotUrl(DEFAULT_SITE_IMAGES[slot.key])}
                      className="rounded-full border border-[#EAECF0] px-2.5 py-1 text-[10px] font-semibold text-[#475467] hover:border-[#D0D5DD] hover:text-[#101828]"
                    >
                      Reset Default
                    </button>
                  </div>

                  {/* Exact px & size spec pills */}
                  <div className="flex flex-wrap gap-1.5 font-mono-id text-[10px]">
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                      Recommended: {slot.recommendedPx}
                    </span>
                    <span className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[#344054]">
                      Min: {slot.minPx}
                    </span>
                    <span className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[#344054]">
                      Ratio: {slot.aspectRatio}
                    </span>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-700">
                      Max: {slot.maxSize}
                    </span>
                  </div>

                  {/* Full-color live preview */}
                  <div className="overflow-hidden rounded-xl border border-[#EAECF0] bg-[#F9FAFB]">
                    <img
                      src={currentUrl || DEFAULT_SITE_IMAGES[slot.key]}
                      alt={slot.label}
                      className="h-40 w-full object-cover"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-[#475467]">Image URL</label>
                    <input
                      value={currentUrl}
                      onChange={(e) => updateSlotUrl(e.target.value)}
                      placeholder={DEFAULT_SITE_IMAGES[slot.key]}
                      className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[11px] text-[#101828]"
                    />
                  </div>

                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#EAECF0] bg-[#F9FAFB] px-4 py-2.5 font-semibold text-[#344054] hover:border-[#D0D5DD] hover:text-[#101828]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{isUploading ? 'Uploading image...' : 'Upload New Image (JPG / PNG / WebP)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={isUploading}
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingSlot(slot.key);
                        onError('');
                        try {
                          const dataUrl = await readFileAsDataUrl(file);
                          const res = await ckcService.adminApi.uploadCmsImage(slot.key, dataUrl);
                          updateSlotUrl(res.url);
                          onToast(`Uploaded "${slot.label}". Click Save Draft or Publish Live to apply.`);
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Failed to upload image.');
                        } finally {
                          setUploadingSlot(null);
                        }
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
