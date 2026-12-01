import type { ClubSettingsConfig, SiteCmsConfig, SiteCmsImagesConfig } from '../types/ckc';

export const DEFAULT_SITE_IMAGES: SiteCmsImagesConfig = {
  logoUrl: '/images/ckc-logo.jpg',
  heroBannerUrl: '/images/hero-chessboard.jpg',
  aboutImageUrl: '/images/hero-chessboard.jpg',
  aboutCard1Url: '/images/tournament-showcase.jpg',
  aboutCard2Url: '/images/academy-bg.jpg',
  aboutCard3Url: '/images/playerid-bg.jpg',
  academyBannerUrl: '/images/academy-bg.jpg',
  contactBannerUrl: '/images/playerid-bg.jpg',
  defaultTournamentPosterUrl: '/images/tournament-showcase.jpg',
  gallery1Url: '/images/hero-chessboard.jpg',
  gallery2Url: '/images/tournament-showcase.jpg',
  gallery3Url: '/images/academy-bright-board.jpg',
  gallery4Url: '/images/white-studio-gold-chess.jpg',
  gallery5Url: '/images/about-bg.jpg',
  gallery6Url: '/images/hero-editorial-daylight.jpg',
  ogImageUrl: '/images/hero-chessboard.jpg',
};

export const DEFAULT_CLUB_SETTINGS: ClubSettingsConfig = {
  organizationName: 'Chess Knight Club',
  registrationCode: 'CKC-INDIA-2026',
  allowPublicRegistrations: true,
  requireKycForTournament: false,
  maxRegistrationsPerEmail: 4,
  certificateSignatoryName: 'Tournament Director',
  certificateSignatoryTitle: 'Chess Knight Club (chessknightclub.in)',
  maintenanceMode: false,
  maintenanceBannerText: 'Scheduled portal maintenance in progress.',
};

export const DEFAULT_SITE_CMS_CONFIG: SiteCmsConfig = {
  branding: {
    clubName: 'Chess Knight Club',
    shortName: 'CKC',
    tagline: 'Official ID & Season 2',
    domain: 'https://chessknightclub.in',
    businessEmail: 'business@chessknightclub.in',
    supportEmail: 'chessknightc@gmail.com',
    phone: '',
  },
  hero: {
    badgeText: '♔ Chess Knight Club • chessknightclub.in',
    headlinePrefix: 'Welcome to',
    headlineHighlight: 'Chess Knight Club',
    headlineSuffix: 'where every move builds mastery',
    subtitle:
      'We build structured over-the-board tournaments, beginner online coaching concepts, and permanent CKC Player IDs with complete transparency.',
    primaryCtaLabel: 'Register Now',
    secondaryCtaLabel: 'Explore Tournaments',
    bannerImageUrl: '/images/hero-chessboard.jpg',
    showCountdown: true,
  },
  marquee: {
    items: [
      'MIND MASTERS OPEN SEASON 2 — STARTS 3RD JANUARY 2027',
      '4 CATEGORIES: UNDER 19 • UNDER 15 • UNDER 13 • OPEN',
      'OPEN 1ST PRIZE ₹4,000 • TOP 10 RECOGNIZED PER CATEGORY',
      'CKC ACADEMY — 4-WEEK / 12-SESSION BEGINNER PROGRAM CONCEPT',
      'PERMANENT CKC PLAYER ID FORMAT: CKC-2026-000001',
    ],
  },
  about: {
    eyebrow: 'About Us',
    title: 'Chess Knight Club',
    leadParagraph:
      'Chess Knight Club (CKC) is dedicated to organizing fair, clearly documented chess competitions, beginner coaching pathways, and institutional collaborations across India.',
    secondaryParagraph:
      'Every tournament fee, prize breakdown, and registration workflow is backed by transparent rules and modular architecture:',
    ctaLabel: 'View Mind Masters S2',
  },
  faqs: [
    {
      id: 'faq_id',
      question: 'How do I receive my permanent CKC Player ID?',
      answer:
        'Create your free CKC Player Profile using Register. Once submitted with KYC documents, your unique CKC-YYYY-NNNNNN ID is issued permanently for all CKC events.',
    },
    {
      id: 'faq_prizes',
      question: 'Are certificates & medals awarded beyond the Top 3?',
      answer:
        'Yes. Every Mind Masters Season 2 category awards Cash + Medal + Certificate to Top 3 finishers, and Medals + Certificates to 4th–10th places.',
    },
    {
      id: 'faq_academy',
      question: 'When do CKC Academy batches begin?',
      answer:
        'Join the free CKC Academy Waitlist on the Academy section. Waitlisted students are emailed directly prior to batch confirmation.',
    },
  ],
  sponsors: [],
  navigation: [
    { label: 'Home', href: '#home', visible: true },
    { label: 'About', href: '#about', visible: true },
    { label: 'Tournaments', href: '#tournaments', visible: true },
    { label: 'Academy', href: '#academy', visible: true },
    { label: 'Player ID', href: '#player-id', visible: true },
    { label: 'Announcements', href: '#announcements', visible: true },
    { label: 'Contact', href: '#contact', visible: true },
  ],
  footer: {
    description:
      'Building structured chess tournaments, beginner coaching concepts, and institutional partnerships with transparent rules and player-first clarity.',
    copyrightText: '© Chess Knight Club (chessknightclub.in). Built transparently for chess players.',
  },
  seo: {
    metaTitle: 'Chess Knight Club (CKC) — Tournaments, Academy & Official Player ID',
    metaDescription:
      'Chess Knight Club (https://chessknightclub.in) — Organized chess tournaments including Mind Masters Open Season 2, structured beginner academy programs, institutional partnerships, and CKC Player IDs.',
  },
  sections: {
    showAbout: true,
    showTournaments: true,
    showAcademy: true,
    showPlayerId: true,
    showAnnouncements: true,
    showContact: true,
    showFaqs: true,
  },
  images: DEFAULT_SITE_IMAGES,
};
