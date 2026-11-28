import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { serverConfig } from './config.ts';
import {
  ckcRepository,
  parsePermissions,
  parseStringArray,
  type UserRecord,
} from './repository.ts';
import {
  ALL_PANEL_PERMISSIONS,
  attachAuthOptional,
  type AuthenticatedRequest,
  hashPassword,
  type PanelPermission,
  requireAnyPanelAccess,
  requireAuth,
  requirePanelPermission,
  requireRole,
  ROLE_DEFAULT_PERMISSIONS,
  signAuthToken,
  type UserRole,
  verifyPassword,
} from './security.ts';
import {
  createPaymentOrderRecord,
  isGatewayConfigured,
  type PaymentGatewayId,
  verifyGatewaySignature,
} from './services/paymentService.ts';
import {
  formatCampaignEmail,
  formatManualRegistrationEmail,
  formatOtpVerificationEmail,
  formatWelcomePlayerEmail,
  sendZohoMailNotification,
  verifyZohoSmtpConnection,
} from './services/mailService.ts';
import type { EmailTargetGroup, EmailTemplateKey, SiteCmsConfig } from '../src/types/ckc.ts';

const AUTHORITATIVE_TOURNAMENT_CATEGORIES: Record<
  'u19' | 'u15' | 'u13' | 'open',
  { name: string; entryFeeInr: number }
> = {
  u19: { name: 'Under 19', entryFeeInr: 300 },
  u15: { name: 'Under 15', entryFeeInr: 300 },
  u13: { name: 'Under 13', entryFeeInr: 300 },
  open: { name: 'Open Category', entryFeeInr: 400 },
};

const CKC_ID_PATTERN = /^CKC-\d{4}-\d{6}$/;

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function parseValidDobDdMmYyyy(dobRaw: string): { valid: boolean; birthYear?: number } {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dobRaw.trim());
  if (!match) return { valid: false };
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1920 || year > 2025 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { valid: false };
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return { valid: false };
  }
  return { valid: true, birthYear: year };
}

function saveBase64Upload(params: {
  userId: string;
  fileType: 'player_photo' | 'aadhaar_photo';
  dataUrl: string;
  allowPdf?: boolean;
}): string {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
    params.dataUrl.trim()
  );
  if (!match) {
    throw new Error(`Invalid file upload format for ${params.fileType}.`);
  }
  const mime = match[1].toLowerCase();
  const ext = ALLOWED_MIME_EXTENSIONS[mime];
  if (!ext || (ext === 'pdf' && !params.allowPdf)) {
    throw new Error(
      params.allowPdf
        ? 'Aadhaar upload must be JPG, PNG, WEBP, or PDF.'
        : 'Player photo must be JPG, PNG, or WEBP.'
    );
  }
  const buffer = Buffer.from(match[2], 'base64');
  const maxBytes = 2.5 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error(
      `${params.fileType === 'player_photo' ? 'Player photo' : 'Aadhaar card photo'} must be under 2.5 MB.`
    );
  }

  const uploadDir = path.resolve(process.cwd(), 'data', 'uploads', params.userId);
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `${params.fileType}.${ext}`;
  const fullPath = path.join(uploadDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return path.relative(process.cwd(), fullPath).replaceAll('\\', '/');
}

function saveTournamentMediaUpload(params: {
  tournamentId: string;
  prefix: 'poster' | 'gallery';
  dataUrl: string;
}): string {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    params.dataUrl.trim()
  );
  if (!match) {
    throw new Error('Tournament media must be a valid JPG, PNG, or WEBP image.');
  }
  const ext = ALLOWED_MIME_EXTENSIONS[match[1].toLowerCase()] ?? 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  const maxBytes = 3 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error('Tournament image must be under 3 MB.');
  }
  const safeTid = path.basename(params.tournamentId);
  const uploadDir = path.resolve(process.cwd(), 'data', 'uploads', 'tournaments', safeTid);
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `${params.prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
  const fullPath = path.join(uploadDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return path.relative(process.cwd(), fullPath).replaceAll('\\', '/');
}

function saveReceiptUpload(params: { expenseId: string; dataUrl: string }): string {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
    params.dataUrl.trim()
  );
  if (!match) {
    throw new Error('Receipt file must be a valid JPG, PNG, WEBP, or PDF.');
  }
  const mime = match[1].toLowerCase();
  const ext = ALLOWED_MIME_EXTENSIONS[mime];
  if (!ext) {
    throw new Error('Receipt file must be JPG, PNG, WEBP, or PDF.');
  }
  const buffer = Buffer.from(match[2], 'base64');
  const maxBytes = 3 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error('Receipt file must be under 3 MB.');
  }
  const uploadDir = path.resolve(process.cwd(), 'data', 'uploads', 'receipts');
  fs.mkdirSync(uploadDir, { recursive: true });
  const safeId = path.basename(params.expenseId).replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}_${Date.now()}.${ext}`;
  const fullPath = path.join(uploadDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return path.relative(process.cwd(), fullPath).replaceAll('\\', '/');
}

function saveCmsBannerUpload(dataUrl: string): string {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error('Banner image must be JPG, PNG, or WEBP.');
  }
  const ext = ALLOWED_MIME_EXTENSIONS[match[1].toLowerCase()] ?? 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  const maxBytes = 3.5 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new Error('Banner image must be under 3.5 MB.');
  }
  const uploadDir = path.resolve(process.cwd(), 'data', 'uploads', 'cms');
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `hero_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
  const fullPath = path.join(uploadDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return `/api/site-config/media/${encodeURIComponent(filename)}`;
}

const CKC_EMAIL_TEMPLATES: Array<{
  key: EmailTemplateKey;
  label: string;
  subject: string;
  bodyText: string;
}> = [
    {
      key: 'welcome',
      label: 'Welcome to Chess Knight Club',
      subject: 'Welcome to Chess Knight Club — Your Permanent ID {{ckc_player_id}}',
      bodyText:
        'Dear {{player_name}},\n\nWelcome to Chess Knight Club (chessknightclub.in).\nYour CKC Player ID is {{ckc_player_id}}.\nKeep this permanent ID handy for upcoming Mind Masters tournaments and CKC Academy programs.\n\nWarm regards,\nChess Knight Club Team',
    },
    {
      key: 'registration',
      label: 'Tournament Registration Confirmation',
      subject: 'Mind Masters Season 2 — Registration Update for {{player_name}}',
      bodyText:
        'Dear {{player_name}},\n\nThank you for registering with Chess Knight Club ({{ckc_player_id}}).\nPlease carry a valid age/identity proof on tournament day and report 30 minutes prior to Round 1.\n\nRegards,\nChess Knight Club Arbiter Desk',
    },
    {
      key: 'payment',
      label: 'Payment Verification / Reminder',
      subject: 'Payment Status Notice — Chess Knight Club',
      bodyText:
        'Dear {{player_name}},\n\nThis is a gentle notification regarding your tournament entry payment status for Mind Masters Season 2.\nIf you have already completed your payment, kindly reply with your Order ID.\n\nBest regards,\nCKC Finance Team',
    },
    {
      key: 'schedule_change',
      label: 'Schedule / Venue Notice',
      subject: 'Important Schedule & Reporting Update — Mind Masters Season 2',
      bodyText:
        'Dear {{player_name}},\n\nPlease review the updated reporting schedule and round timings published on chessknightclub.in under the Tournaments & Announcements sections.\n\nRegards,\nCKC Tournament Committee',
    },
    {
      key: 'winner_notice',
      label: 'Winner & Merit Award Notice',
      subject: 'Congratulations from Chess Knight Club — Official Result & Award Notice',
      bodyText:
        'Dear {{player_name}},\n\nCongratulations on your performance at Chess Knight Club! Your official certificate and award details will be coordinated by our Tournament Operations team.\n\nWell played,\nChess Knight Club',
    },
    {
      key: 'custom',
      label: 'Custom Club Communication',
      subject: 'Announcement from Chess Knight Club',
      bodyText:
        'Dear {{player_name}},\n\nWe have an important update from Chess Knight Club (chessknightclub.in).\n\nRegards,\nChess Knight Club',
    },
  ];

const VALID_TOURNAMENT_STATUSES = [
  'draft',
  'upcoming',
  'registration_open',
  'registration_closed',
  'full',
  'ongoing',
  'completed',
  'cancelled',
  'postponed',
] as const;

async function resolveAuthoritativeCategory(tournamentIdRaw: string | undefined, categoryIdRaw: string) {
  const tournamentId = (tournamentIdRaw || 'mind-masters-open-s2').trim();
  const tournament = await ckcRepository.findTournamentById(tournamentId);
  if (tournament) {
    const dbCat = await ckcRepository.findTournamentCategory(tournamentId, categoryIdRaw);
    return { tournament, dbCat };
  }
  return { tournament: null, dbCat: null };
}

function sanitizeUser(row: UserRecord) {
  const role = row.role;
  const permissions =
    role === 'admin'
      ? ALL_PANEL_PERMISSIONS
      : parsePermissions(row.panel_permissions);

  return {
    id: row.id,
    username: row.username ?? undefined,
    fullName: row.full_name,
    firstName: row.first_name ?? undefined,
    lastName: row.last_name ?? undefined,
    fatherName: row.father_name ?? undefined,
    motherName: row.mother_name ?? undefined,
    dateOfBirth: row.date_of_birth ?? undefined,
    aadhaarMasked: row.aadhaar_masked ?? undefined,
    district: row.district ?? undefined,
    state: row.state ?? undefined,
    address: row.address ?? undefined,
    photoUploaded: Boolean(row.photo_path),
    aadhaarUploaded: Boolean(row.aadhaar_photo_path),
    photoPath: row.photo_path ?? undefined,
    aadhaarPhotoPath: row.aadhaar_photo_path ?? undefined,
    agreedToClubTerms: Boolean(row.agreed_to_club_terms),
    agreedAtIso: row.agreed_at ?? undefined,
    email: row.email,
    phone: row.phone ?? undefined,
    city: row.city ?? undefined,
    birthYear: typeof row.birth_year === 'number' ? row.birth_year : undefined,
    role,
    panelPermissions: permissions,
    isActive: row.is_active === undefined ? true : Boolean(row.is_active),
    department: row.department ?? undefined,
    designation: row.designation ?? undefined,
    adminNotes: row.admin_notes ?? undefined,
    ckcPlayerId: row.ckc_player_id,
    playerIdStatus: row.player_id_status,
    createdAtIso: row.created_at,
  };
}

async function writeAuditLog(
  req: AuthenticatedRequest,
  params: {
    action: string;
    entityType: string;
    entityId?: string | null;
    summary: string;
    previousValue?: Record<string, unknown> | null;
    newValue?: Record<string, unknown> | null;
    actorOverride?: {
      id: string;
      username?: string;
      fullName: string;
      role: string;
    };
  }
): Promise<void> {
  try {
    const actor = params.actorOverride ?? {
      id: req.auth?.sub ?? 'system',
      username: req.auth?.username,
      fullName: req.auth?.fullName ?? req.auth?.username ?? req.auth?.email ?? 'System',
      role: req.auth?.role ?? 'system',
    };
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ??
      req.ip ??
      null;

    await ckcRepository.recordAuditLog({
      id: `aud_${crypto.randomUUID()}`,
      actor_user_id: actor.id === 'system' ? null : actor.id,
      actor_username: actor.username ?? null,
      actor_name: actor.fullName,
      actor_role: actor.role,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      summary: params.summary,
      previous_value: params.previousValue ?? null,
      new_value: params.newValue ?? null,
      ip_address: ip,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn(
      '[CKC AuditLog] Failed to record entry:',
      err instanceof Error ? err.message : err
    );
  }
}

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      const dbStatus = await ckcRepository.testConnection();
      res.json({
        ok: dbStatus.ok,
        service: 'chess-knight-club-api',
        database: dbStatus.engine,
        databaseDetail: dbStatus.detail,
        supabaseConfigured: serverConfig.supabase.isConfigured,
        gatewaysConfigured: {
          razorpay: isGatewayConfigured('razorpay'),
          cashfree: isGatewayConfigured('cashfree'),
          phonepe: isGatewayConfigured('phonepe'),
          payu: isGatewayConfigured('payu'),
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Health check failed',
      });
    }
  });

  app.get('/api/tournaments', async (_req, res) => {
    try {
      const tournaments = await ckcRepository.listTournaments({
        includeUnpublished: false,
        includeArchived: false,
      });
      res.json({ tournaments });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load tournaments.',
      });
    }
  });

  app.get('/api/tournaments/:id/media/:filename', (req, res) => {
    try {
      const safeTid = path.basename(String(req.params.id));
      const safeFile = path.basename(String(req.params.filename));
      const absPath = path.resolve(
        process.cwd(),
        'data',
        'uploads',
        'tournaments',
        safeTid,
        safeFile
      );
      if (!fs.existsSync(absPath)) {
        res.status(404).json({ error: 'Media file not found.' });
        return;
      }
      res.sendFile(absPath);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read media file.',
      });
    }
  });

  // Public Announcements feed (DB-managed by Admin Panel)
  app.get('/api/announcements', async (_req, res) => {
    try {
      const rows = await ckcRepository.listAnnouncements();
      const items = rows.map((row) => ({
        id: row.id,
        category: row.category,
        title: row.title,
        dateLabel: row.date_label,
        statusTag: row.status_tag,
        summary: row.summary,
        details: parseStringArray(row.details),
        createdAtIso: row.created_at,
      }));
      res.json({ announcements: items });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load announcements.',
      });
    }
  });

  // 1. Auth & Permanent Backend CKC Player ID Issuance with Full Club Registration KYC
  app.post('/api/auth/register', async (req, res) => {
    try {
      const firstName = String(req.body?.firstName ?? '').trim();
      const lastName = String(req.body?.lastName ?? '').trim();
      const fatherName = String(req.body?.fatherName ?? '').trim();
      const motherName = String(req.body?.motherName ?? '').trim();
      const dateOfBirth = String(req.body?.dateOfBirth ?? '').trim();
      const aadhaarDigits = String(req.body?.aadhaarNumber ?? '').replace(/\s+/g, '');
      const district = String(req.body?.district ?? '').trim();
      const state = String(req.body?.state ?? '').trim();
      const address = String(req.body?.address ?? '').trim();
      const playerPhotoDataUrl = String(req.body?.playerPhotoDataUrl ?? '');
      const aadhaarPhotoDataUrl = String(req.body?.aadhaarPhotoDataUrl ?? '');
      const agreedToClubTerms = req.body?.agreedToClubTerms === true;

      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const phone = String(req.body?.phone ?? '').trim();
      const password = String(req.body?.password ?? '');
      const emailVerificationToken = String(req.body?.emailVerificationToken ?? '').trim();

      if (firstName.length < 2 || lastName.length < 1) {
        res.status(400).json({ error: 'First name and last name are required.' });
        return;
      }
      if (fatherName.length < 2 || motherName.length < 2) {
        res.status(400).json({ error: "Father's name and Mother's name are required." });
        return;
      }
      const dobCheck = parseValidDobDdMmYyyy(dateOfBirth);
      if (!dobCheck.valid || !dobCheck.birthYear) {
        res.status(400).json({
          error: 'Date of Birth must be a valid calendar date in DD/MM/YYYY format.',
        });
        return;
      }
      if (!/^\d{12}$/.test(aadhaarDigits)) {
        res.status(400).json({ error: 'Aadhaar Card Number must be exactly 12 digits.' });
        return;
      }
      if (district.length < 2 || state.length < 2) {
        res.status(400).json({ error: 'District and State are required.' });
        return;
      }
      if (address.length < 8) {
        res.status(400).json({ error: 'Please enter a complete residential address.' });
        return;
      }
      if (!playerPhotoDataUrl || !aadhaarPhotoDataUrl) {
        res.status(400).json({
          error: 'Both Player Photo and Aadhaar Card Photo uploads are required.',
        });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      const verifiedEmailPayload = verifyOtpToken(emailVerificationToken, 'register_verify');
      if (!verifiedEmailPayload || verifiedEmailPayload.email !== email) {
        res.status(400).json({
          error: 'Email verification is required or has expired. Please verify your email OTP.',
        });
        return;
      }
      if (!/^[+\d\s()-]{10,16}$/.test(phone)) {
        res.status(400).json({ error: 'Please provide a valid phone number.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }
      if (!agreedToClubTerms) {
        res.status(400).json({
          error:
            'You must agree to the Chess Knight Club agreement and their decisions to register.',
        });
        return;
      }

      const existingEmail = await ckcRepository.findUserByEmail(email);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const aadhaarHash = crypto
        .createHash('sha256')
        .update(aadhaarDigits)
        .digest('hex');
      const existingAadhaar = await ckcRepository.findUserByAadhaarHash(aadhaarHash);
      if (existingAadhaar) {
        res.status(409).json({
          error: 'This Aadhaar Card Number is already registered with a CKC Player ID.',
        });
        return;
      }

      const userId = `usr_${crypto.randomUUID()}`;
      let photoPath: string;
      let aadhaarPhotoPath: string;
      try {
        photoPath = saveBase64Upload({
          userId,
          fileType: 'player_photo',
          dataUrl: playerPhotoDataUrl,
          allowPdf: false,
        });
        aadhaarPhotoPath = saveBase64Upload({
          userId,
          fileType: 'aadhaar_photo',
          dataUrl: aadhaarPhotoDataUrl,
          allowPdf: true,
        });
      } catch (uploadErr) {
        res.status(400).json({
          error:
            uploadErr instanceof Error ? uploadErr.message : 'File upload validation failed.',
        });
        return;
      }

      const fullName = `${firstName} ${lastName}`.trim();
      const aadhaarMasked = `XXXX-XXXX-${aadhaarDigits.slice(-4)}`;
      const ckcPlayerId = await ckcRepository.allocateCkcPlayerId(2026);
      const passwordHash = hashPassword(password);
      const createdAt = new Date().toISOString();

      const created = await ckcRepository.createUser({
        id: userId,
        username: null,
        full_name: fullName,
        first_name: firstName,
        last_name: lastName,
        father_name: fatherName,
        mother_name: motherName,
        date_of_birth: dateOfBirth,
        aadhaar_masked: aadhaarMasked,
        aadhaar_hash: aadhaarHash,
        district,
        state,
        address,
        photo_path: photoPath,
        aadhaar_photo_path: aadhaarPhotoPath,
        agreed_to_club_terms: true,
        agreed_at: createdAt,
        email,
        password_hash: passwordHash,
        phone,
        city: `${district}, ${state}`,
        birth_year: dobCheck.birthYear,
        role: 'player',
        panel_permissions: [],
        is_active: true,
        ckc_player_id: ckcPlayerId,
        created_at: createdAt,
      });

      const user = sanitizeUser(created);
      const token = signAuthToken({
        sub: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        panelPermissions: user.panelPermissions,
        ckcPlayerId: user.ckcPlayerId,
      });

      // Send welcome email with CKC Player ID (non-blocking — email failure must not break registration)
      void sendZohoMailNotification({
        to: email,
        replyTo: serverConfig.emails.business,
        ...formatWelcomePlayerEmail({
          playerName: fullName,
          ckcPlayerId,
          email,
          registeredByAdmin: false,
        }),
      });

      res.status(201).json({
        mode: 'live_backend',
        storageEngine: ckcRepository.getEngine(),
        token,
        user,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Registration failed.',
      });
    }
  });

  // Supports Sign In by Username OR Email
  app.post('/api/auth/login', async (req, res) => {
    try {
      const identifier = String(
        req.body?.identifier ?? req.body?.email ?? req.body?.username ?? ''
      ).trim();
      const password = String(req.body?.password ?? '');

      if (!identifier || !password) {
        res.status(400).json({ error: 'Email or Username and password are required.' });
        return;
      }

      const row = await ckcRepository.findUserByIdentifier(identifier);
      if (!row || !verifyPassword(password, row.password_hash)) {
        res.status(401).json({ error: 'Invalid credentials.' });
        return;
      }

      if (row.is_active === false || row.is_active === 0) {
        res.status(403).json({ error: 'This account has been disabled by an administrator.' });
        return;
      }

      const user = sanitizeUser(row);
      const token = signAuthToken({
        sub: user.id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        panelPermissions: user.panelPermissions,
        ckcPlayerId: user.ckcPlayerId,
      });

      if (user.role !== 'player' || user.panelPermissions.length > 0) {
        await writeAuditLog(req, {
          action: 'auth.staff_login',
          entityType: 'session',
          entityId: user.id,
          summary: `${user.username ?? user.email} (${user.role}) signed into CKC panel.`,
          actorOverride: {
            id: user.id,
            username: user.username,
            fullName: user.fullName,
            role: user.role,
          },
        });
      }

      res.json({
        mode: 'live_backend',
        storageEngine: ckcRepository.getEngine(),
        token,
        user,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Login failed.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const row = await ckcRepository.findUserById(req.auth!.sub);
      if (!row) {
        res.status(404).json({ error: 'User account no longer exists.' });
        return;
      }
      if (row.is_active === false || row.is_active === 0) {
        res.status(403).json({ error: 'Account is disabled.' });
        return;
      }

      res.json({
        mode: 'live_backend',
        storageEngine: ckcRepository.getEngine(),
        user: sanitizeUser(row),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load profile.',
      });
    }
  });

  // 1b. Player Portal Aggregate Data (authenticated player)
  app.get('/api/player/portal', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await ckcRepository.findUserById(req.auth!.sub);
      if (!user) {
        res.status(404).json({ error: 'Player account not found.' });
        return;
      }

      const [
        registrations,
        allPublishedResults,
        tournaments,
        announcements,
        allWaitlist,
        allInquiries,
      ] = await Promise.all([
        ckcRepository.listRegistrationsForUser(user.id, user.email),
        ckcRepository.listTournamentResults({ publishedOnly: true }),
        ckcRepository.listTournaments({ includeDrafts: false }),
        ckcRepository.listAnnouncements(),
        ckcRepository.listAllWaitlist(),
        ckcRepository.listAllInquiries(),
      ]);

      const playerIdUpper = user.ckc_player_id.toUpperCase();
      const myResults = allPublishedResults.filter(
        (r) =>
          (r.ckc_player_id && r.ckc_player_id.toUpperCase() === playerIdUpper) ||
          registrations.some((reg) => reg.id === r.registration_id)
      );

      const academyWaitlist = allWaitlist.filter(
        (w) => w.email.trim().toLowerCase() === user.email.trim().toLowerCase()
      );
      const inquiries = allInquiries.filter(
        (inq) => inq.email.trim().toLowerCase() === user.email.trim().toLowerCase()
      );

      // Compute leaderboard from published tournament results
      const leaderMap = new Map<
        string,
        {
          ckcPlayerId: string | null;
          playerName: string;
          tournaments: Set<string>;
          bestRank: number;
          totalPrizeInr: number;
          medalsCount: number;
          certificatesCount: number;
        }
      >();
      for (const r of allPublishedResults) {
        const key = (r.ckc_player_id || r.player_name).trim().toUpperCase();
        const existing = leaderMap.get(key) ?? {
          ckcPlayerId: r.ckc_player_id,
          playerName: r.player_name,
          tournaments: new Set<string>(),
          bestRank: r.rank_position,
          totalPrizeInr: 0,
          medalsCount: 0,
          certificatesCount: 0,
        };
        existing.tournaments.add(r.tournament_id);
        existing.bestRank = Math.min(existing.bestRank, r.rank_position);
        existing.totalPrizeInr += Number(r.cash_prize_inr || 0);
        if (r.rank_position <= 10 || /medal|trophy|champion|place/i.test(r.award_title)) {
          existing.medalsCount += 1;
        }
        if (r.certificate_code) {
          existing.certificatesCount += 1;
        }
        leaderMap.set(key, existing);
      }

      const leaderboard = Array.from(leaderMap.values())
        .sort((a, b) => a.bestRank - b.bestRank || b.totalPrizeInr - a.totalPrizeInr)
        .slice(0, 25)
        .map((entry, idx) => ({
          rank: idx + 1,
          ckcPlayerId: entry.ckcPlayerId,
          playerName: entry.playerName,
          tournamentsCount: entry.tournaments.size,
          bestRank: entry.bestRank,
          totalPrizeInr: entry.totalPrizeInr,
          medalsCount: entry.medalsCount,
          certificatesCount: entry.certificatesCount,
        }));

      const distinctPlayedTournaments = new Set(myResults.map((r) => r.tournament_id));
      const confirmedRegistrations = registrations.filter(
        (r) => r.payment_status === 'paid_verified'
      ).length;
      const pendingPayments = registrations.filter(
        (r) => r.payment_status === 'pending_payment'
      ).length;
      const upcomingTournaments = tournaments.filter((t) =>
        ['upcoming', 'registration_open', 'ongoing'].includes(t.status)
      ).length;
      const bestTournamentRank =
        myResults.length > 0 ? Math.min(...myResults.map((r) => r.rank_position)) : null;
      const totalMedals = myResults.filter(
        (r) => r.rank_position <= 10 || /medal|trophy|champion|place/i.test(r.award_title)
      ).length;
      const certificatesEarned = myResults.filter((r) => Boolean(r.certificate_code)).length;

      // Read player photo as data URL if saved on disk
      let photoDataUrl: string | null = null;
      if (user.photo_path) {
        try {
          const absPath = path.resolve(process.cwd(), user.photo_path);
          if (fs.existsSync(absPath)) {
            const ext = path.extname(absPath).slice(1).toLowerCase();
            const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
            photoDataUrl = `data:${mime};base64,${fs.readFileSync(absPath).toString('base64')}`;
          }
        } catch {
          photoDataUrl = null;
        }
      }

      res.json({
        profile: sanitizeUser(user),
        photoDataUrl,
        stats: {
          totalTournamentsPlayed: distinctPlayedTournaments.size,
          upcomingTournaments,
          confirmedRegistrations,
          totalWins: 0,
          totalDraws: 0,
          totalLosses: 0,
          bestTournamentRank,
          totalMedals,
          certificatesEarned,
          academyCoursesEnrolled: academyWaitlist.length,
          learningProgressPct: 0,
          pendingPayments,
        },
        registrations: registrations.map((r) => ({
          id: r.id,
          user_id: r.user_id,
          ckc_player_id: r.ckc_player_id,
          tournament_id: r.tournament_id,
          category_id: r.category_id,
          category_name: r.category_name,
          entry_fee_inr: Number(r.entry_fee_inr),
          player_name: r.player_name,
          email: r.email,
          phone: r.phone,
          city: r.city,
          preferred_gateway: r.preferred_gateway,
          order_id: r.order_id,
          payment_status: r.payment_status,
          registration_status: r.registration_status || 'pending',
          attendance_status: r.attendance_status || 'unmarked',
          admin_notes: r.admin_notes || '',
          created_at: r.created_at,
        })),
        results: myResults,
        leaderboard,
        tournaments,
        announcements: announcements.map((a) => ({
          id: a.id,
          category: a.category,
          title: a.title,
          dateLabel: a.date_label,
          statusTag: a.status_tag,
          summary: a.summary,
          details: parseStringArray(a.details_json),
          isPublished: a.is_published !== false && a.is_published !== 0,
          scheduledFor: a.scheduled_for ?? null,
          imageUrl: a.image_url ?? null,
          targetGroup: (a.target_group as EmailTargetGroup) ?? 'all_players',
        })),
        academyWaitlist: academyWaitlist.map((w) => ({
          id: w.id,
          name: w.name,
          email: w.email,
          phone: w.phone,
          status: w.status,
          createdAt: w.created_at,
        })),
        inquiries: inquiries.map((i) => ({
          id: i.id,
          name: i.name,
          email: i.email,
          category: i.category,
          message: i.message,
          status: i.status,
          mail_status: i.mail_status,
          created_at: i.created_at,
        })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load player portal.',
      });
    }
  });

  app.patch('/api/player/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await ckcRepository.findUserById(req.auth!.sub);
      if (!user) {
        res.status(404).json({ error: 'Player account not found.' });
        return;
      }
      const phone = req.body?.phone !== undefined ? String(req.body.phone).trim() : user.phone;
      const district =
        req.body?.district !== undefined ? String(req.body.district).trim() : user.district;
      const state = req.body?.state !== undefined ? String(req.body.state).trim() : user.state;
      const address =
        req.body?.address !== undefined ? String(req.body.address).trim() : user.address;
      const playerPhotoDataUrl = String(req.body?.playerPhotoDataUrl ?? '').trim();

      let photoPath = user.photo_path;
      if (playerPhotoDataUrl) {
        photoPath = saveBase64Upload({
          userId: user.id,
          fileType: 'player_photo',
          dataUrl: playerPhotoDataUrl,
          allowPdf: false,
        });
      }

      const updated = await ckcRepository.updateUserByAdmin(user.id, {
        phone: phone || null,
        district: district || null,
        state: state || null,
        address: address || null,
        city: district && state ? `${district}, ${state}` : user.city,
        photo_path: photoPath,
      });

      res.json({ profile: sanitizeUser(updated ?? user) });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    }
  });

  app.post('/api/player/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');
      if (!currentPassword || newPassword.length < 8) {
        res.status(400).json({
          error: 'Current password and a new password of at least 8 characters are required.',
        });
        return;
      }
      const user = await ckcRepository.findUserById(req.auth!.sub);
      if (!user || !verifyPassword(currentPassword, user.password_hash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      await ckcRepository.updateUserByAdmin(user.id, {
        password_hash: hashPassword(newPassword),
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to change password.',
      });
    }
  });

  // 2. Public CKC Player ID Verification
  app.get('/api/players/verify/:ckcPlayerId', async (req, res) => {
    try {
      const candidate = String(req.params.ckcPlayerId ?? '').trim().toUpperCase();
      const formatValid = CKC_ID_PATTERN.test(candidate);

      if (!formatValid) {
        res.json({
          ckcPlayerId: candidate,
          formatValid: false,
          registered: false,
          message: 'Invalid CKC Player ID format. Expected CKC-YYYY-NNNNNN.',
        });
        return;
      }

      const row = await ckcRepository.findPublicPlayerByCkcId(candidate);
      if (!row) {
        res.json({
          ckcPlayerId: candidate,
          formatValid: true,
          registered: false,
          message: 'Valid CKC format, but no registered player holds this ID yet.',
        });
        return;
      }

      const regionLabel =
        row.district && row.state
          ? `${row.district}, ${row.state}`
          : row.city || 'India';

      res.json({
        ckcPlayerId: candidate,
        formatValid: true,
        registered: true,
        playerName: row.full_name,
        city: regionLabel,
        status: row.player_id_status,
        issuedAtIso: row.created_at,
        message: 'Verified official CKC Player ID in registry.',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Registry lookup failed.',
      });
    }
  });

  // 3. Tournament Registration & Server-Verified Payment Order Creation
  app.post(
    '/api/registrations',
    attachAuthOptional,
    async (req: AuthenticatedRequest, res) => {
      try {
        const tournamentId = String(req.body?.tournamentId ?? 'mind-masters-open-s2').trim();
        const categoryId = String(req.body?.categoryId ?? '').trim();

        const { tournament, dbCat } = await resolveAuthoritativeCategory(
          tournamentId,
          categoryId
        );

        let resolvedCategoryName: string;
        let resolvedFeeInr: number;

        if (tournament && dbCat) {
          if (
            tournament.isArchived ||
            !tournament.isPublished ||
            !['upcoming', 'registration_open'].includes(tournament.status)
          ) {
            res.status(400).json({
              error: `Registrations are not currently open for ${tournament.title} (status: ${tournament.status}).`,
            });
            return;
          }
          if (!dbCat.is_enabled || !dbCat.registration_open) {
            res.status(400).json({
              error: `Registration is currently closed for ${dbCat.name}.`,
            });
            return;
          }
          const matchedStats = tournament.categories.find(
            (c) => c.categoryKey === categoryId
          )?.stats;
          if (
            dbCat.max_seats !== null &&
            matchedStats &&
            matchedStats.totalCount >= dbCat.max_seats
          ) {
            res.status(409).json({
              error: `${dbCat.name} has reached its maximum seat capacity (${dbCat.max_seats}).`,
            });
            return;
          }
          resolvedCategoryName = dbCat.name;
          resolvedFeeInr = Number(dbCat.entry_fee_inr);
        } else {
          const fallbackSpec =
            AUTHORITATIVE_TOURNAMENT_CATEGORIES[
            categoryId as keyof typeof AUTHORITATIVE_TOURNAMENT_CATEGORIES
            ];
          if (!fallbackSpec) {
            res.status(400).json({ error: 'Invalid tournament category selected.' });
            return;
          }
          resolvedCategoryName = fallbackSpec.name;
          resolvedFeeInr = fallbackSpec.entryFeeInr;
        }

        const playerName = String(req.body?.playerName ?? '').trim();
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const phone = String(req.body?.phone ?? '').trim();
        const city = String(req.body?.city ?? '').trim() || 'India';
        const preferredGateway = String(
          req.body?.preferredPaymentGateway ?? 'razorpay'
        ) as PaymentGatewayId;

        if (!['razorpay', 'cashfree', 'phonepe', 'payu'].includes(preferredGateway)) {
          res.status(400).json({ error: 'Unsupported payment gateway option.' });
          return;
        }
        if (playerName.length < 2) {
          res.status(400).json({ error: 'Player full name is required.' });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Valid email address is required.' });
          return;
        }
        if (phone.length < 7) {
          res.status(400).json({ error: 'Valid phone number is required.' });
          return;
        }

        const registrationId = `reg_${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();
        const orderResult = createPaymentOrderRecord({
          gateway: preferredGateway,
          registrationId,
          amountInr: resolvedFeeInr,
        });

        const userId = req.auth?.sub ?? null;
        const ckcPlayerId =
          req.auth?.ckcPlayerId ??
          (req.body?.ckcPlayerIdInput &&
            CKC_ID_PATTERN.test(String(req.body.ckcPlayerIdInput).trim().toUpperCase())
            ? String(req.body.ckcPlayerIdInput).trim().toUpperCase()
            : null);

        await ckcRepository.createRegistrationAndLedger({
          registration: {
            id: registrationId,
            user_id: userId,
            ckc_player_id: ckcPlayerId,
            tournament_id: tournament?.id ?? tournamentId,
            category_id: categoryId,
            category_name: resolvedCategoryName,
            entry_fee_inr: resolvedFeeInr,
            player_name: playerName,
            email,
            phone,
            city,
            preferred_gateway: preferredGateway,
            order_id: orderResult.orderId,
            payment_status: 'pending_payment',
            verification_mode: orderResult.mode,
            created_at: createdAt,
          },
          ledgerId: `led_${crypto.randomUUID()}`,
        });

        res.status(201).json({
          registration: {
            id: registrationId,
            tournamentId: tournament?.id ?? tournamentId,
            categoryId,
            categoryName: resolvedCategoryName,
            entryFeeInr: resolvedFeeInr,
            playerName,
            email,
            phone,
            city,
            ckcPlayerId,
            preferredPaymentGateway: preferredGateway,
            orderId: orderResult.orderId,
            paymentState: 'pending_payment',
            verificationMode: orderResult.mode,
            gatewayConfigured: orderResult.gatewayConfigured,
            gatewayMessage: orderResult.message,
            createdAtIso: createdAt,
          },
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Registration failed.',
        });
      }
    }
  );

  app.get(
    '/api/registrations/mine',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const rows = await ckcRepository.listRegistrationsForUser(
          req.auth!.sub,
          req.auth!.email
        );
        res.json({ registrations: rows });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error ? err.message : 'Failed to load registrations.',
        });
      }
    }
  );

  app.post('/api/payments/verify', async (req, res) => {
    try {
      const registrationId = String(req.body?.registrationId ?? '').trim();
      const orderId = String(req.body?.orderId ?? '').trim();
      const paymentId = String(req.body?.paymentId ?? '').trim();
      const signature = String(req.body?.signature ?? '').trim();

      if (!registrationId || !orderId || !paymentId || !signature) {
        res.status(400).json({
          error:
            'registrationId, orderId, paymentId, and signature are all required.',
        });
        return;
      }

      const reg = await ckcRepository.findRegistrationByIdAndOrder(
        registrationId,
        orderId
      );
      if (!reg) {
        res
          .status(404)
          .json({ error: 'Matching registration and orderId not found.' });
        return;
      }

      const gateway = reg.preferred_gateway as PaymentGatewayId;
      const verification = verifyGatewaySignature({
        gateway,
        orderId,
        paymentId,
        signature,
      });

      if (!verification.verified) {
        res.status(400).json({
          verified: false,
          error: verification.reason,
        });
        return;
      }

      const verifiedAt = new Date().toISOString();
      await ckcRepository.markRegistrationPaymentVerified({
        registrationId,
        paymentId,
        verifiedAt,
      });

      res.json({
        verified: true,
        message: verification.reason,
        registrationId,
        paymentStatus: 'paid_verified',
        verifiedAt,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Payment verification failed.',
      });
    }
  });

  // 4. CKC Academy 4-Week Beginner Program Waitlist
  app.post(
    '/api/academy/waitlist',
    attachAuthOptional,
    async (req: AuthenticatedRequest, res) => {
      try {
        const fullName = String(req.body?.fullName ?? '').trim();
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const phone = String(req.body?.phone ?? '').trim() || null;
        const city = String(req.body?.city ?? '').trim() || null;
        const notes = String(req.body?.notes ?? '').trim() || null;

        if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res
            .status(400)
            .json({ error: 'Valid full name and email are required.' });
          return;
        }

        const id = `acad_${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();

        await ckcRepository.addAcademyWaitlist({
          id,
          user_id: req.auth?.sub ?? null,
          full_name: fullName,
          email,
          phone,
          city,
          notes,
          created_at: createdAt,
        });

        res.status(201).json({
          id,
          status: 'waitlisted',
          programId: 'ckc-beginner-4week',
          createdAtIso: createdAt,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Waitlist submission failed.',
        });
      }
    }
  );

  // 5. Contact & Partnership Inquiries -> Saved directly to CKC Database
  app.post('/api/inquiries', async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const email = String(req.body?.email ?? '').trim();
      const phone = String(req.body?.phone ?? '').trim() || null;
      const organization = String(req.body?.organization ?? '').trim() || null;
      const category = String(req.body?.category ?? 'General Inquiry').trim();
      const requestedMailbox = String(req.body?.targetMailbox ?? '')
        .trim()
        .toLowerCase();
      const message = String(req.body?.message ?? '').trim();

      if (name.length < 2) {
        res
          .status(400)
          .json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }
      if (message.length < 15) {
        res
          .status(400)
          .json({ error: 'Message must be at least 15 characters.' });
        return;
      }

      const targetMailbox =
        requestedMailbox === serverConfig.emails.support.toLowerCase()
          ? serverConfig.emails.support
          : serverConfig.emails.business;

      const id = `inq_${crypto.randomUUID()}`;
      const createdAt = new Date().toISOString();

      await ckcRepository.createInquiry({
        id,
        name,
        email,
        phone,
        organization,
        category,
        target_mailbox: targetMailbox,
        message,
        mail_status: 'stored_smtp_unconfigured',
        mail_error: null,
        status: 'new',
        admin_note: null,
        created_at: createdAt,
      });

      res.status(201).json({
        id,
        name,
        email,
        phone: phone ?? '',
        organization: organization ?? '',
        category,
        targetMailbox,
        message,
        submittedAtIso: createdAt,
        deliveryMode: 'database_saved',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Inquiry submission failed.',
      });
    }
  });

  // 6. Admin & CKC Member Panel APIs
  app.get(
    '/api/admin/overview',
    requireAuth,
    requireAnyPanelAccess,
    async (req: AuthenticatedRequest, res) => {
      try {
        const overview = await ckcRepository.getAdminOverview();
        const permissions =
          req.auth!.role === 'admin'
            ? ALL_PANEL_PERMISSIONS
            : req.auth!.panelPermissions;

        res.json({
          viewerRole: req.auth!.role,
          viewerPermissions: permissions,
          storageEngine: ckcRepository.getEngine(),
          ...overview,
        });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to load panel overview.',
        });
      }
    }
  );

  // Players Directory & KYC Management
  app.get(
    '/api/admin/players',
    requireAuth,
    requirePanelPermission('players'),
    async (_req, res) => {
      try {
        const rows = await ckcRepository.listAllUsers();
        res.json({ players: rows.map(sanitizeUser) });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load players.',
        });
      }
    }
  );

  app.post(
    '/api/admin/players',
    requireAuth,
    requirePanelPermission('players'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const firstName = String(req.body?.firstName ?? '').trim();
        const lastName = String(req.body?.lastName ?? '').trim();
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const password = String(req.body?.password ?? '');
        const phone = String(req.body?.phone ?? '').trim() || null;
        const fatherName = String(req.body?.fatherName ?? '').trim() || null;
        const motherName = String(req.body?.motherName ?? '').trim() || null;
        const dateOfBirth = String(req.body?.dateOfBirth ?? '').trim() || null;
        const district = String(req.body?.district ?? '').trim() || null;
        const state = String(req.body?.state ?? '').trim() || null;
        const address = String(req.body?.address ?? '').trim() || null;

        if (firstName.length < 2 || !lastName) {
          res.status(400).json({ error: 'First and last name are required.' });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Valid email address is required.' });
          return;
        }
        if (password.length < 8) {
          res.status(400).json({ error: 'Password must be at least 8 characters.' });
          return;
        }
        if (dateOfBirth && !parseValidDobDdMmYyyy(dateOfBirth).valid) {
          res.status(400).json({ error: 'Date of birth must be DD/MM/YYYY.' });
          return;
        }
        const existing = await ckcRepository.findUserByEmail(email);
        if (existing) {
          res.status(409).json({ error: 'Email already exists.' });
          return;
        }

        const ckcPlayerId = await ckcRepository.allocateCkcPlayerId(2026);
        const nowIso = new Date().toISOString();
        const birthYear = dateOfBirth
          ? parseValidDobDdMmYyyy(dateOfBirth).birthYear ?? null
          : null;
        const userId = `usr_${crypto.randomUUID()}`;
        const playerPhotoDataUrl = String(req.body?.playerPhotoDataUrl ?? '').trim();
        let photoPath: string | null = null;
        if (playerPhotoDataUrl) {
          try {
            photoPath = saveBase64Upload({
              userId,
              fileType: 'player_photo',
              dataUrl: playerPhotoDataUrl,
              allowPdf: false,
            });
          } catch (uploadErr) {
            res.status(400).json({
              error:
                uploadErr instanceof Error ? uploadErr.message : 'Player photo upload failed.',
            });
            return;
          }
        }

        const created = await ckcRepository.createUser({
          id: userId,
          username: null,
          full_name: `${firstName} ${lastName}`.trim(),
          first_name: firstName,
          last_name: lastName,
          father_name: fatherName,
          mother_name: motherName,
          date_of_birth: dateOfBirth,
          aadhaar_masked: null,
          aadhaar_hash: null,
          district,
          state,
          address,
          photo_path: photoPath,
          aadhaar_photo_path: null,
          agreed_to_club_terms: true,
          agreed_at: nowIso,
          email,
          password_hash: hashPassword(password),
          phone,
          city: district && state ? `${district}, ${state}` : null,
          birth_year: birthYear,
          role: 'player',
          panel_permissions: [],
          is_active: true,
          ckc_player_id: ckcPlayerId,
          created_at: nowIso,
        });

        await writeAuditLog(req, {
          action: 'player.create',
          entityType: 'user',
          entityId: created.id,
          summary: `Added player ${created.full_name} (${created.ckc_player_id}).`,
          newValue: { ckcPlayerId: created.ckc_player_id, email: created.email },
        });

        // Send welcome email with CKC Player ID (non-blocking)
        void sendZohoMailNotification({
          to: email,
          replyTo: serverConfig.emails.business,
          ...formatWelcomePlayerEmail({
            playerName: `${firstName} ${lastName}`.trim(),
            ckcPlayerId: created.ckc_player_id,
            email,
            registeredByAdmin: true,
          }),
        });

        res.status(201).json({ player: sanitizeUser(created) });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create player.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/players/:id',
    requireAuth,
    requirePanelPermission('players'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = String(req.params.id);
        const firstName =
          req.body?.firstName !== undefined ? String(req.body.firstName).trim() : undefined;
        const lastName =
          req.body?.lastName !== undefined ? String(req.body.lastName).trim() : undefined;
        const district =
          req.body?.district !== undefined ? String(req.body.district).trim() || null : undefined;
        const state =
          req.body?.state !== undefined ? String(req.body.state).trim() || null : undefined;

        const updates: Parameters<typeof ckcRepository.updateUserByAdmin>[1] = {};
        if (firstName !== undefined) updates.first_name = firstName || null;
        if (lastName !== undefined) updates.last_name = lastName || null;
        if (firstName !== undefined || lastName !== undefined) {
          const existing = await ckcRepository.findUserById(userId);
          if (!existing) {
            res.status(404).json({ error: 'Player not found.' });
            return;
          }
          const fn = firstName ?? existing.first_name ?? '';
          const ln = lastName ?? existing.last_name ?? '';
          updates.full_name = `${fn} ${ln}`.trim() || existing.full_name;
        }
        if (req.body?.fatherName !== undefined) {
          updates.father_name = String(req.body.fatherName).trim() || null;
        }
        if (req.body?.motherName !== undefined) {
          updates.mother_name = String(req.body.motherName).trim() || null;
        }
        if (req.body?.dateOfBirth !== undefined) {
          const dob = String(req.body.dateOfBirth).trim();
          if (dob && !parseValidDobDdMmYyyy(dob).valid) {
            res.status(400).json({ error: 'DOB must be DD/MM/YYYY.' });
            return;
          }
          updates.date_of_birth = dob || null;
        }
        if (district !== undefined) updates.district = district;
        if (state !== undefined) updates.state = state;
        if (district !== undefined || state !== undefined) {
          updates.city = [district, state].filter(Boolean).join(', ') || null;
        }
        if (req.body?.address !== undefined) {
          updates.address = String(req.body.address).trim() || null;
        }
        if (req.body?.phone !== undefined) {
          updates.phone = String(req.body.phone).trim() || null;
        }
        if (
          req.body?.playerIdStatus === 'verified' ||
          req.body?.playerIdStatus === 'pending_verification'
        ) {
          updates.player_id_status = req.body.playerIdStatus;
        }
        if (typeof req.body?.isActive === 'boolean') {
          updates.is_active = req.body.isActive;
        }
        if (req.body?.adminNotes !== undefined) {
          updates.admin_notes = String(req.body.adminNotes).trim() || null;
        }
        if (req.body?.ckcPlayerId !== undefined) {
          const checkUser = await ckcRepository.findUserById(userId);
          if (checkUser && String(req.body.ckcPlayerId).trim() !== checkUser.ckc_player_id) {
            res.status(400).json({
              error: 'Permanent CKC Player IDs are immutable and cannot be changed or duplicated.',
            });
            return;
          }
        }

        const updated = await ckcRepository.updateUserByAdmin(userId, updates);
        if (!updated) {
          res.status(404).json({ error: 'Player not found.' });
          return;
        }
        await writeAuditLog(req, {
          action: 'player.update',
          entityType: 'user',
          entityId: updated.id,
          summary: `Updated player ${updated.full_name} (${updated.ckc_player_id}).`,
          newValue: updates as Record<string, unknown>,
        });
        res.json({ player: sanitizeUser(updated) });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update player.',
        });
      }
    }
  );

  app.get(
    '/api/admin/players/:id/history',
    requireAuth,
    requirePanelPermission('players'),
    async (req, res) => {
      try {
        const userId = String(req.params.id);
        const user = await ckcRepository.findUserById(userId);
        if (!user) {
          res.status(404).json({ error: 'Player not found.' });
          return;
        }
        const history = await ckcRepository.getPlayerFullHistory(user);
        res.json(history);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load player history.',
        });
      }
    }
  );

  // Authenticated Admin Photo / Aadhaar Upload Viewer
  app.get(
    '/api/admin/uploads/:userId/:kind',
    requireAuth,
    requirePanelPermission('players'),
    async (req, res) => {
      try {
        const userId = String(req.params.userId);
        const kind = String(req.params.kind);
        if (kind !== 'player_photo' && kind !== 'aadhaar_photo') {
          res.status(400).json({ error: 'Invalid upload kind.' });
          return;
        }

        const user = await ckcRepository.findUserById(userId);
        if (!user) {
          res.status(404).json({ error: 'Player not found.' });
          return;
        }

        const relPath =
          kind === 'player_photo' ? user.photo_path : user.aadhaar_photo_path;
        if (!relPath) {
          res.status(404).json({ error: 'No uploaded file for this player.' });
          return;
        }

        const uploadsRoot = path.resolve(process.cwd(), 'data', 'uploads');
        const resolved = path.resolve(process.cwd(), relPath);
        if (!resolved.startsWith(uploadsRoot) || !fs.existsSync(resolved)) {
          res.status(404).json({ error: 'Uploaded file not found on disk.' });
          return;
        }

        res.sendFile(resolved);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load file.',
        });
      }
    }
  );

  // Tournament Registrations & Finance Management
  app.get(
    '/api/admin/registrations',
    requireAuth,
    requirePanelPermission('registrations'),
    async (_req, res) => {
      try {
        const registrations = await ckcRepository.listAllRegistrations();
        res.json({ registrations });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load registrations.',
        });
      }
    }
  );

  app.post(
    '/api/admin/registrations',
    requireAuth,
    requirePanelPermission('registrations'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const tournamentId = String(req.body?.tournamentId ?? 'mind-masters-open-s2').trim();
        const categoryId = String(req.body?.categoryId ?? '').trim();
        const { tournament, dbCat } = await resolveAuthoritativeCategory(
          tournamentId,
          categoryId
        );
        const fallbackSpec =
          AUTHORITATIVE_TOURNAMENT_CATEGORIES[
          categoryId as keyof typeof AUTHORITATIVE_TOURNAMENT_CATEGORIES
          ];
        const categoryName = dbCat?.name ?? fallbackSpec?.name;
        const entryFeeInr = dbCat ? Number(dbCat.entry_fee_inr) : fallbackSpec?.entryFeeInr;
        if (!categoryName || entryFeeInr === undefined) {
          res.status(400).json({ error: 'Invalid category.' });
          return;
        }
        const playerName = String(req.body?.playerName ?? '').trim();
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const phone = String(req.body?.phone ?? '').trim();
        const city = String(req.body?.city ?? '').trim() || 'India';
        const paymentStatus = String(req.body?.paymentStatus ?? 'pending_payment');
        if (!['pending_payment', 'paid_verified', 'cancelled'].includes(paymentStatus)) {
          res.status(400).json({ error: 'Invalid payment status.' });
          return;
        }
        if (playerName.length < 2 || !email || phone.length < 7) {
          res.status(400).json({ error: 'Player name, email, and phone are required.' });
          return;
        }

        const registrationId = `reg_${crypto.randomUUID()}`;
        const createdAt = new Date().toISOString();
        const orderId = `ckc_manual_${Date.now()}`;
        const matchedUser = await ckcRepository.findUserByEmail(email);
        const resolvedCkcPlayerId = req.body?.ckcPlayerId
          ? String(req.body.ckcPlayerId).trim().toUpperCase()
          : matchedUser?.ckc_player_id ?? null;

        await ckcRepository.createRegistrationAndLedger({
          registration: {
            id: registrationId,
            user_id: matchedUser?.id ?? null,
            ckc_player_id: resolvedCkcPlayerId,
            tournament_id: tournament?.id ?? tournamentId,
            category_id: categoryId,
            category_name: categoryName,
            entry_fee_inr: entryFeeInr,
            player_name: playerName,
            email,
            phone,
            city,
            preferred_gateway: 'razorpay',
            order_id: orderId,
            payment_status: paymentStatus,
            verification_mode: 'admin_created',
            created_at: createdAt,
          },
          ledgerId: `led_${crypto.randomUUID()}`,
        });

        await writeAuditLog(req, {
          action: 'registration.create_manual',
          entityType: 'registration',
          entityId: registrationId,
          summary: `Added manual entry for ${playerName} (${categoryName}, ₹${entryFeeInr}, ${paymentStatus}).`,
          newValue: { tournamentId, categoryId, paymentStatus, entryFeeInr },
        });

        void sendZohoMailNotification({
          to: email,
          replyTo: serverConfig.emails.business,
          ...formatManualRegistrationEmail({
            playerName,
            ckcPlayerId: resolvedCkcPlayerId,
            categoryName,
            tournamentTitle: tournament?.title ?? 'Mind Masters Open Chess Tournament — Season 2',
            entryFeeInr,
            paymentStatus,
            orderId,
          }),
        });

        res.status(201).json({ ok: true, id: registrationId });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create registration.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/registrations/:id',
    requireAuth,
    requirePanelPermission('registrations'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const regId = String(req.params.id);
        const before = await ckcRepository.findRegistrationById(regId);
        if (!before) {
          res.status(404).json({ error: 'Registration not found.' });
          return;
        }

        const updates: Parameters<typeof ckcRepository.updateRegistrationByAdmin>[1] = {};
        if (req.body?.playerName !== undefined) {
          const pn = String(req.body.playerName).trim();
          if (pn.length < 2) {
            res.status(400).json({ error: 'Player name must be at least 2 characters.' });
            return;
          }
          updates.player_name = pn;
        }
        if (req.body?.email !== undefined) {
          const em = String(req.body.email).trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
            res.status(400).json({ error: 'Valid email is required.' });
            return;
          }
          updates.email = em;
        }
        if (req.body?.phone !== undefined) {
          updates.phone = String(req.body.phone).trim();
        }
        if (req.body?.city !== undefined) {
          updates.city = String(req.body.city).trim() || 'India';
        }
        if (req.body?.registrationStatus !== undefined) {
          const rs = String(req.body.registrationStatus);
          if (!['pending', 'approved', 'rejected', 'cancelled', 'waitlisted'].includes(rs)) {
            res.status(400).json({ error: 'Invalid registrationStatus.' });
            return;
          }
          updates.registration_status = rs;
          if (rs === 'waitlisted') updates.is_waitlisted = true;
        }
        if (req.body?.attendanceStatus !== undefined) {
          const att = String(req.body.attendanceStatus);
          if (!['pending', 'present', 'absent'].includes(att)) {
            res.status(400).json({ error: 'Invalid attendanceStatus.' });
            return;
          }
          updates.attendance_status = att;
        }
        if (typeof req.body?.isWaitlisted === 'boolean') {
          updates.is_waitlisted = req.body.isWaitlisted;
        }
        if (req.body?.adminNotes !== undefined) {
          updates.admin_notes = String(req.body.adminNotes).trim() || null;
        }
        if (req.body?.paymentStatus !== undefined) {
          const ps = String(req.body.paymentStatus);
          if (!['pending_payment', 'paid_verified', 'cancelled'].includes(ps)) {
            res.status(400).json({ error: 'Invalid paymentStatus.' });
            return;
          }
          updates.payment_status = ps;
          updates.verified_at = ps === 'paid_verified' ? new Date().toISOString() : null;
        }

        await ckcRepository.updateRegistrationByAdmin(regId, updates);
        await writeAuditLog(req, {
          action: 'registration.update',
          entityType: 'registration',
          entityId: regId,
          summary: `Updated registration ${regId} (${before.player_name}).`,
          previousValue: {
            playerName: before.player_name,
            registrationStatus: before.registration_status ?? 'pending',
            paymentStatus: before.payment_status,
            attendanceStatus: before.attendance_status ?? 'pending',
          },
          newValue: updates as Record<string, unknown>,
        });

        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update registration.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/registrations/:id/status',
    requireAuth,
    requirePanelPermission('registrations'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const regId = String(req.params.id);
        const nextStatus = String(req.body?.paymentStatus ?? '');
        if (!['pending_payment', 'paid_verified', 'cancelled'].includes(nextStatus)) {
          res.status(400).json({ error: 'Invalid paymentStatus.' });
          return;
        }

        const verifiedAt =
          nextStatus === 'paid_verified' ? new Date().toISOString() : null;
        const updated = await ckcRepository.updateRegistrationStatusByAdmin({
          registrationId: regId,
          nextStatus,
          verifiedAt,
        });

        if (!updated) {
          res.status(404).json({ error: 'Registration not found.' });
          return;
        }

        await writeAuditLog(req, {
          action: 'registration.update_status',
          entityType: 'registration',
          entityId: regId,
          summary: `Reconciled registration ${regId} status to ${nextStatus}.`,
          newValue: { paymentStatus: nextStatus },
        });

        res.json({ ok: true, id: regId, paymentStatus: nextStatus });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to update registration status.',
        });
      }
    }
  );

  // Contact Us Inquiries Management
  app.get(
    '/api/admin/inquiries',
    requireAuth,
    requirePanelPermission('inquiries'),
    async (_req, res) => {
      try {
        const inquiries = await ckcRepository.listAllInquiries();
        res.json({ inquiries });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load inquiries.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/inquiries/:id',
    requireAuth,
    requirePanelPermission('inquiries'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const status =
          req.body?.status !== undefined ? String(req.body.status) : undefined;
        if (status && !['new', 'in_progress', 'contacted', 'resolved'].includes(status)) {
          res.status(400).json({ error: 'Invalid inquiry status.' });
          return;
        }
        const admin_note =
          req.body?.adminNote !== undefined
            ? String(req.body.adminNote).trim() || null
            : undefined;

        const ok = await ckcRepository.updateInquiryByAdmin(id, {
          status,
          admin_note,
        });
        if (!ok) {
          res.status(404).json({ error: 'Inquiry not found.' });
          return;
        }
        await writeAuditLog(req, {
          action: 'inquiry.update',
          entityType: 'inquiry',
          entityId: id,
          summary: `Updated inquiry ${id}${status ? ` (status: ${status})` : ''}.`,
          newValue: { status, admin_note },
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update inquiry.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/inquiries/:id',
    requireAuth,
    requirePanelPermission('inquiries'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const inquiryId = String(req.params.id);
        const ok = await ckcRepository.deleteInquiryByAdmin(inquiryId);
        if (!ok) {
          res.status(404).json({ error: 'Inquiry not found.' });
          return;
        }
        await writeAuditLog(req, {
          action: 'inquiry.delete',
          entityType: 'inquiry',
          entityId: inquiryId,
          summary: `Deleted inquiry ${inquiryId}.`,
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to delete inquiry.',
        });
      }
    }
  );

  // Academy Waitlist Management
  app.get(
    '/api/admin/waitlist',
    requireAuth,
    requirePanelPermission('academy'),
    async (_req, res) => {
      try {
        const waitlist = await ckcRepository.listAllWaitlist();
        res.json({ waitlist });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load waitlist.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/waitlist/:id',
    requireAuth,
    requirePanelPermission('academy'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const waitlistId = String(req.params.id);
        const status = String(req.body?.status ?? '');
        if (!['waitlisted', 'enrolled', 'cancelled'].includes(status)) {
          res.status(400).json({ error: 'Invalid waitlist status.' });
          return;
        }
        const ok = await ckcRepository.updateWaitlistStatus(
          waitlistId,
          status
        );
        if (!ok) {
          res.status(404).json({ error: 'Waitlist entry not found.' });
          return;
        }
        await writeAuditLog(req, {
          action: 'waitlist.update_status',
          entityType: 'academy_waitlist',
          entityId: waitlistId,
          summary: `Updated academy waitlist entry ${waitlistId} to ${status}.`,
          newValue: { status },
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update waitlist.',
        });
      }
    }
  );

  // Dynamic Announcements CMS
  app.post(
    '/api/admin/announcements',
    requireAuth,
    requirePanelPermission('announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const category = String(req.body?.category ?? '') as
          | 'Tournaments'
          | 'Academy'
          | 'Platform';
        const title = String(req.body?.title ?? '').trim();
        const dateLabel = String(req.body?.dateLabel ?? 'Official Notice').trim();
        const statusTag = String(req.body?.statusTag ?? 'Active').trim();
        const summary = String(req.body?.summary ?? '').trim();
        const details = Array.isArray(req.body?.details)
          ? req.body.details.map((d: unknown) => String(d).trim()).filter(Boolean)
          : [];

        if (!['Tournaments', 'Academy', 'Platform'].includes(category)) {
          res.status(400).json({ error: 'Invalid announcement category.' });
          return;
        }
        if (title.length < 4 || summary.length < 10) {
          res.status(400).json({ error: 'Title and summary are required.' });
          return;
        }

        const created = await ckcRepository.createAnnouncement({
          id: `ann_${crypto.randomUUID()}`,
          category,
          title,
          date_label: dateLabel,
          status_tag: statusTag,
          summary,
          details,
          created_by: req.auth!.sub,
          created_at: new Date().toISOString(),
        });

        await writeAuditLog(req, {
          action: 'announcement.create',
          entityType: 'announcement',
          entityId: created.id,
          summary: `Published announcement "${created.title}" (${created.category}).`,
          newValue: { title: created.title, category: created.category },
        });

        res.status(201).json({
          announcement: {
            id: created.id,
            category: created.category,
            title: created.title,
            dateLabel: created.date_label,
            statusTag: created.status_tag,
            summary: created.summary,
            details: parseStringArray(created.details),
            createdAtIso: created.created_at,
          },
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create announcement.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/announcements/:id',
    requireAuth,
    requirePanelPermission('announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const updates: Parameters<typeof ckcRepository.updateAnnouncement>[1] = {};
        if (req.body?.category && ['Tournaments', 'Academy', 'Platform'].includes(req.body.category)) {
          updates.category = req.body.category;
        }
        if (req.body?.title !== undefined) updates.title = String(req.body.title).trim();
        if (req.body?.dateLabel !== undefined) {
          updates.date_label = String(req.body.dateLabel).trim();
        }
        if (req.body?.statusTag !== undefined) {
          updates.status_tag = String(req.body.statusTag).trim();
        }
        if (req.body?.summary !== undefined) {
          updates.summary = String(req.body.summary).trim();
        }
        if (Array.isArray(req.body?.details)) {
          updates.details = req.body.details
            .map((d: unknown) => String(d).trim())
            .filter(Boolean);
        }

        const ok = await ckcRepository.updateAnnouncement(id, updates);
        if (!ok) {
          res.status(404).json({ error: 'Announcement not found.' });
          return;
        }
        await writeAuditLog(req, {
          action: 'announcement.update',
          entityType: 'announcement',
          entityId: id,
          summary: `Updated announcement ${id}.`,
          newValue: updates as Record<string, unknown>,
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update announcement.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/announcements/:id',
    requireAuth,
    requirePanelPermission('announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const annId = String(req.params.id);
        const ok = await ckcRepository.deleteAnnouncement(annId);
        if (!ok) {
          res.status(404).json({ error: 'Announcement not found.' });
          return;
        }
        await writeAuditLog(req, {
          action: 'announcement.delete',
          entityType: 'announcement',
          entityId: annId,
          summary: `Deleted announcement ${annId}.`,
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to delete announcement.',
        });
      }
    }
  );

  // Immutable Audit Logs Viewer
  app.get(
    '/api/admin/audit-logs',
    requireAuth,
    requirePanelPermission('audit_logs'),
    async (req, res) => {
      try {
        const limitRaw = Number(req.query.limit ?? 150);
        const limit = Number.isFinite(limitRaw) ? limitRaw : 150;
        const logs = await ckcRepository.listAuditLogs(limit);
        res.json({ logs });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load audit logs.',
        });
      }
    }
  );

  // Team & Sub-Admin Member Panel Creation (Admin Role or 'team' permission)
  app.get(
    '/api/admin/team',
    requireAuth,
    requirePanelPermission('team'),
    async (_req, res) => {
      try {
        const allUsers = await ckcRepository.listAllUsers();
        const staff = allUsers
          .filter((u) => u.role !== 'player' || parsePermissions(u.panel_permissions).length > 0)
          .map(sanitizeUser);
        res.json({ members: staff });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load team panels.',
        });
      }
    }
  );

  app.post(
    '/api/admin/team',
    requireAuth,
    requirePanelPermission('team'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const fullName = String(req.body?.fullName ?? '').trim();
        const username = String(req.body?.username ?? '')
          .trim()
          .toLowerCase();
        const email =
          String(req.body?.email ?? '').trim().toLowerCase() ||
          `${username}@chessknightclub.in`;
        const password = String(req.body?.password ?? '');
        const role = String(req.body?.role ?? 'finance') as UserRole;
        const department = req.body?.department
          ? String(req.body.department).trim() || null
          : null;
        const designation = req.body?.designation
          ? String(req.body.designation).trim() || null
          : null;
        const requestedPermissions = Array.isArray(req.body?.panelPermissions)
          ? (req.body.panelPermissions as unknown[])
            .map(String)
            .filter((p): p is PanelPermission =>
              ALL_PANEL_PERMISSIONS.includes(p as PanelPermission)
            )
          : [];

        if (fullName.length < 2) {
          res.status(400).json({ error: 'Member full name is required.' });
          return;
        }
        if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
          res.status(400).json({
            error:
              'Username must be 3–32 characters using lowercase letters, numbers, underscores, dots, or hyphens.',
          });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Valid email is required.' });
          return;
        }
        if (password.length < 8) {
          res.status(400).json({ error: 'Password must be at least 8 characters.' });
          return;
        }
        const allowedStaffRoles: Exclude<UserRole, 'player'>[] = [
          'admin',
          'finance',
          'marketing',
          'tournament_manager',
          'coach',
          'custom',
        ];
        if (!allowedStaffRoles.includes(role as Exclude<UserRole, 'player'>)) {
          res.status(400).json({ error: 'Invalid staff panel role.' });
          return;
        }

        const existingUser = await ckcRepository.findUserByUsername(username);
        if (existingUser) {
          res.status(409).json({ error: 'Username is already in use.' });
          return;
        }
        const existingEmail = await ckcRepository.findUserByEmail(email);
        if (existingEmail) {
          res.status(409).json({ error: 'Email is already in use.' });
          return;
        }

        const staffRole = role as Exclude<UserRole, 'player'>;
        const finalPermissions: PanelPermission[] =
          staffRole === 'admin'
            ? ALL_PANEL_PERMISSIONS
            : requestedPermissions.length > 0
              ? requestedPermissions
              : ROLE_DEFAULT_PERMISSIONS[staffRole];

        const ckcPlayerId = await ckcRepository.allocateCkcPlayerId(2026);
        const nowIso = new Date().toISOString();

        const created = await ckcRepository.createUser({
          id: `usr_staff_${crypto.randomUUID()}`,
          username,
          full_name: fullName,
          first_name: fullName.split(' ')[0] ?? fullName,
          last_name: fullName.split(' ').slice(1).join(' ') || null,
          father_name: null,
          mother_name: null,
          date_of_birth: null,
          aadhaar_masked: null,
          aadhaar_hash: null,
          district: null,
          state: null,
          address: null,
          photo_path: null,
          aadhaar_photo_path: null,
          agreed_to_club_terms: true,
          agreed_at: nowIso,
          email,
          password_hash: hashPassword(password),
          phone: req.body?.phone ? String(req.body.phone).trim() : null,
          city: null,
          birth_year: null,
          role: staffRole,
          panel_permissions: finalPermissions,
          is_active: true,
          department,
          designation,
          admin_notes: req.body?.adminNotes ? String(req.body.adminNotes).trim() || null : null,
          ckc_player_id: ckcPlayerId,
          created_at: nowIso,
        });

        await writeAuditLog(req, {
          action: 'team.create_member',
          entityType: 'team_member',
          entityId: created.id,
          summary: `Created staff account ${created.username ?? created.email} (${created.role}${department ? ` • ${department}` : ''}).`,
          newValue: {
            role: created.role,
            department,
            designation,
            panelPermissions: finalPermissions,
          },
        });

        res.status(201).json({ member: sanitizeUser(created) });
      } catch (err) {
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to create member panel account.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/team/:id',
    requireAuth,
    requirePanelPermission('team'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetId = String(req.params.id);
        const before = await ckcRepository.findUserById(targetId);
        if (!before) {
          res.status(404).json({ error: 'Member account not found.' });
          return;
        }

        const updates: Parameters<typeof ckcRepository.updateUserByAdmin>[1] = {};

        if (req.body?.fullName !== undefined) {
          const fn = String(req.body.fullName).trim();
          if (fn.length < 2) {
            res.status(400).json({ error: 'Staff full name must be at least 2 characters.' });
            return;
          }
          updates.full_name = fn;
          updates.first_name = fn.split(' ')[0] ?? fn;
          updates.last_name = fn.split(' ').slice(1).join(' ') || null;
        }
        if (req.body?.phone !== undefined) {
          updates.phone = String(req.body.phone).trim() || null;
        }
        if (req.body?.adminNotes !== undefined) {
          updates.admin_notes = String(req.body.adminNotes).trim() || null;
        }
        if (
          req.body?.role &&
          ['admin', 'finance', 'marketing', 'tournament_manager', 'coach', 'custom', 'player'].includes(
            req.body.role
          )
        ) {
          updates.role = req.body.role;
        }
        if (Array.isArray(req.body?.panelPermissions)) {
          updates.panel_permissions = (req.body.panelPermissions as unknown[])
            .map(String)
            .filter((p): p is PanelPermission =>
              ALL_PANEL_PERMISSIONS.includes(p as PanelPermission)
            );
        }
        if (req.body?.department !== undefined) {
          updates.department = String(req.body.department).trim() || null;
        }
        if (req.body?.designation !== undefined) {
          updates.designation = String(req.body.designation).trim() || null;
        }
        if (typeof req.body?.isActive === 'boolean') {
          if (targetId === req.auth!.sub && !req.body.isActive) {
            res.status(400).json({ error: 'You cannot disable your own active admin account.' });
            return;
          }
          updates.is_active = req.body.isActive;
        }

        // Prevent self-lockout or removing the last active Super Admin
        const nextRole = updates.role ?? before.role;
        const nextPerms = updates.panel_permissions ?? parsePermissions(before.panel_permissions);
        const nextActive = updates.is_active ?? Boolean(before.is_active);
        if (
          targetId === req.auth!.sub &&
          nextRole !== 'admin' &&
          (!nextPerms.includes('team') || nextRole === 'player')
        ) {
          res.status(400).json({
            error: 'Safeguard: You cannot remove your own Staff & RBAC management access.',
          });
          return;
        }
        if (
          before.role === 'admin' &&
          Boolean(before.is_active) &&
          (nextRole !== 'admin' || !nextActive)
        ) {
          const allUsers = await ckcRepository.listAllUsers();
          const activeAdmins = allUsers.filter(
            (u) => u.role === 'admin' && (u.is_active === undefined || Boolean(u.is_active))
          );
          if (activeAdmins.length <= 1) {
            res.status(409).json({
              error: 'Safeguard: At least one active Super Admin account must remain.',
            });
            return;
          }
        }

        if (req.body?.newPassword) {
          const pw = String(req.body.newPassword);
          if (pw.length < 8) {
            res.status(400).json({ error: 'New password must be at least 8 characters.' });
            return;
          }
          updates.password_hash = hashPassword(pw);
        }

        const updated = await ckcRepository.updateUserByAdmin(targetId, updates);
        if (!updated) {
          res.status(404).json({ error: 'Member account not found.' });
          return;
        }

        await writeAuditLog(req, {
          action: 'team.update_member',
          entityType: 'team_member',
          entityId: updated.id,
          summary: `Updated staff role/permissions for ${updated.username ?? updated.full_name}.`,
          previousValue: {
            role: before.role,
            department: before.department ?? null,
            designation: before.designation ?? null,
            panelPermissions: parsePermissions(before.panel_permissions),
            isActive: Boolean(before.is_active),
          },
          newValue: {
            role: updated.role,
            department: updated.department ?? null,
            designation: updated.designation ?? null,
            panelPermissions: parsePermissions(updated.panel_permissions),
            isActive: Boolean(updated.is_active),
            passwordReset: Boolean(updates.password_hash),
          },
        });

        res.json({ member: sanitizeUser(updated) });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update member panel.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/team/:id',
    requireAuth,
    requirePanelPermission('team'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetId = String(req.params.id);
        if (targetId === req.auth!.sub) {
          res.status(400).json({ error: 'Safeguard: You cannot revoke your own active account.' });
          return;
        }
        const before = await ckcRepository.findUserById(targetId);
        if (!before) {
          res.status(404).json({ error: 'Staff member not found.' });
          return;
        }
        if (before.role === 'admin' && Boolean(before.is_active)) {
          const allUsers = await ckcRepository.listAllUsers();
          const activeAdmins = allUsers.filter(
            (u) => u.role === 'admin' && (u.is_active === undefined || Boolean(u.is_active))
          );
          if (activeAdmins.length <= 1) {
            res.status(409).json({
              error: 'Safeguard: At least one active Super Admin account must remain.',
            });
            return;
          }
        }

        const updated = await ckcRepository.updateUserByAdmin(targetId, {
          role: 'player',
          panel_permissions: [],
          is_active: false,
        });
        await writeAuditLog(req, {
          action: 'team.revoke_member',
          entityType: 'team_member',
          entityId: targetId,
          summary: `Revoked staff panel access for ${before.username ?? before.full_name} while preserving audit history.`,
          previousValue: {
            role: before.role,
            department: before.department ?? null,
            panelPermissions: parsePermissions(before.panel_permissions),
            isActive: Boolean(before.is_active),
          },
          newValue: { role: 'player', panelPermissions: [], isActive: false },
        });
        res.json({ ok: true, member: updated ? sanitizeUser(updated) : null });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to revoke staff member.',
        });
      }
    }
  );

  app.get(
    '/api/admin/team/:id/activity',
    requireAuth,
    requirePanelPermission('team'),
    async (req, res) => {
      try {
        const targetId = String(req.params.id);
        const member = await ckcRepository.findUserById(targetId);
        if (!member) {
          res.status(404).json({ error: 'Staff member not found.' });
          return;
        }
        const logs = await ckcRepository.listAuditLogsByActor(targetId, 80);
        res.json({ member: sanitizeUser(member), logs });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load staff activity.',
        });
      }
    }
  );

  // Full Tournament Control & Mind Masters Season 2 Management
  app.get(
    '/api/admin/tournaments',
    requireAuth,
    requirePanelPermission('tournaments'),
    async (_req, res) => {
      try {
        const tournaments = await ckcRepository.listTournaments({
          includeUnpublished: true,
          includeArchived: true,
        });
        res.json({ tournaments });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load tournaments.',
        });
      }
    }
  );

  app.post(
    '/api/admin/tournaments',
    requireAuth,
    requirePanelPermission('tournaments'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const title = String(req.body?.title ?? '').trim();
        const description = String(req.body?.description ?? '').trim();
        const startDateLabel = String(req.body?.startDateLabel ?? '').trim();
        const startDateIso = String(req.body?.startDateIso ?? '').trim();
        const venue = String(req.body?.venue ?? 'To be confirmed').trim();
        const formatSummary = String(req.body?.formatSummary ?? 'Open Format').trim();
        const timeControl = String(req.body?.timeControl ?? 'To be confirmed').trim();
        const rounds = String(req.body?.rounds ?? 'To be confirmed').trim();
        const status = String(req.body?.status ?? 'draft');

        if (title.length < 3 || description.length < 10 || !startDateIso) {
          res.status(400).json({
            error: 'Tournament title, description (10+ chars), and start date are required.',
          });
          return;
        }
        if (!(VALID_TOURNAMENT_STATUSES as readonly string[]).includes(status)) {
          res.status(400).json({ error: 'Invalid tournament status.' });
          return;
        }

        const tournamentId = `trn_${crypto.randomUUID().slice(0, 8)}`;
        const nowIso = new Date().toISOString();
        const posterPath = req.body?.posterDataUrl
          ? saveTournamentMediaUpload({
            tournamentId,
            prefix: 'poster',
            dataUrl: String(req.body.posterDataUrl),
          })
          : null;
        const galleryRaw = Array.isArray(req.body?.galleryDataUrls)
          ? (req.body.galleryDataUrls as unknown[])
            .slice(0, 6)
            .map((img) =>
              saveTournamentMediaUpload({
                tournamentId,
                prefix: 'gallery',
                dataUrl: String(img),
              })
            )
          : [];

        const defaultFeeInr = Math.max(0, Number(req.body?.defaultFeeInr ?? 300) || 0);
        const prizePoolInr = Math.max(0, Number(req.body?.prizePoolInr ?? 0) || 0);
        const sponsors = Array.isArray(req.body?.sponsors) ? req.body.sponsors : [];

        const rawCategories = Array.isArray(req.body?.categories)
          ? (req.body.categories as Record<string, unknown>[])
          : [
            {
              categoryKey: 'open',
              name: 'Open Category',
              dayLabel: 'Main Event',
              entryFeeInr: defaultFeeInr,
              firstPrizeInr: Math.round(prizePoolInr * 0.5),
              secondPrizeInr: Math.round(prizePoolInr * 0.3),
              thirdPrizeInr: Math.round(prizePoolInr * 0.2),
            },
          ];

        const categoryRecords = rawCategories.map((c, idx) => {
          const catKey = String(c.categoryKey ?? `cat_${idx + 1}`)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_');
          const first = Math.max(0, Number(c.firstPrizeInr ?? 0) || 0);
          const second = Math.max(0, Number(c.secondPrizeInr ?? 0) || 0);
          const third = Math.max(0, Number(c.thirdPrizeInr ?? 0) || 0);
          return {
            id: `${tournamentId}__${catKey}`,
            tournament_id: tournamentId,
            category_key: catKey,
            name: String(c.name ?? 'Category').trim(),
            day_label: String(c.dayLabel ?? 'Day 1').trim(),
            event_date: startDateIso,
            schedule_text: 'Schedule TBA',
            registration_deadline: null,
            entry_fee_inr: Math.max(0, Number(c.entryFeeInr ?? defaultFeeInr) || 0),
            max_seats: c.maxSeats ? Number(c.maxSeats) : null,
            min_age: null,
            max_age: null,
            eligibility_note: 'Eligible tournament participants.',
            category_prize_pool_inr: first + second + third,
            first_prize_inr: first,
            second_prize_inr: second,
            third_prize_inr: third,
            merit_recognition: 'Top 10 recognition with medals & certificates',
            is_enabled: true,
            registration_open: status === 'registration_open',
            sort_order: idx + 1,
            updated_at: nowIso,
          };
        });

        await ckcRepository.createTournamentWithCategories(
          {
            id: tournamentId,
            slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${tournamentId.slice(-4)}`,
            title,
            season_label: req.body?.seasonLabel ? String(req.body.seasonLabel).trim() : null,
            description,
            organizer: String(req.body?.organizer ?? 'Chess Knight Club').trim(),
            contact_email: req.body?.contactEmail ? String(req.body.contactEmail).trim() : null,
            contact_phone: req.body?.contactPhone ? String(req.body.contactPhone).trim() : null,
            poster_path: posterPath,
            gallery_paths: galleryRaw,
            start_date_label: startDateLabel || startDateIso,
            start_date_iso: startDateIso,
            registration_open_at: req.body?.registrationOpenAt ? String(req.body.registrationOpenAt).trim() : null,
            registration_close_at: req.body?.registrationCloseAt ? String(req.body.registrationCloseAt).trim() : null,
            venue,
            format_summary: formatSummary,
            time_control: timeControl,
            rounds,
            rules_text: req.body?.rulesText ? String(req.body.rulesText).trim() : null,
            eligibility_text: req.body?.eligibilityText ? String(req.body.eligibilityText).trim() : null,
            capacity: req.body?.capacity ? Number(req.body.capacity) : null,
            default_fee_inr: defaultFeeInr,
            prize_pool_inr: prizePoolInr,
            prize_summary_note: req.body?.prizeSummaryNote ? String(req.body.prizeSummaryNote).trim() : null,
            sponsors,
            status,
            is_published: Boolean(req.body?.isPublished ?? status !== 'draft'),
            is_featured: Boolean(req.body?.isFeatured ?? false),
            is_archived: false,
            created_by: req.auth!.sub,
            created_at: nowIso,
            updated_at: nowIso,
          },
          categoryRecords
        );

        const created = await ckcRepository.findTournamentById(tournamentId);
        await writeAuditLog(req, {
          action: 'tournament.create',
          entityType: 'tournament',
          entityId: tournamentId,
          summary: `Created tournament "${title}" (${status}).`,
          newValue: { title, status, prizePoolInr, defaultFeeInr },
        });
        res.status(201).json({ tournament: created });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create tournament.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/tournaments/:id',
    requireAuth,
    requirePanelPermission('tournaments'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const before = await ckcRepository.findTournamentById(id);
        if (!before) {
          res.status(404).json({ error: 'Tournament not found.' });
          return;
        }

        const updates: Parameters<typeof ckcRepository.updateTournament>[1] = {
          updated_at: new Date().toISOString(),
        };

        if (req.body?.title !== undefined) updates.title = String(req.body.title).trim();
        if (req.body?.seasonLabel !== undefined) {
          updates.season_label = String(req.body.seasonLabel).trim() || null;
        }
        if (req.body?.description !== undefined) {
          updates.description = String(req.body.description).trim();
        }
        if (req.body?.organizer !== undefined) {
          updates.organizer = String(req.body.organizer).trim();
        }
        if (req.body?.contactEmail !== undefined) {
          updates.contact_email = String(req.body.contactEmail).trim() || null;
        }
        if (req.body?.contactPhone !== undefined) {
          updates.contact_phone = String(req.body.contactPhone).trim() || null;
        }
        if (req.body?.startDateLabel !== undefined) {
          updates.start_date_label = String(req.body.startDateLabel).trim();
        }
        if (req.body?.startDateIso !== undefined) {
          updates.start_date_iso = String(req.body.startDateIso).trim();
        }
        if (req.body?.registrationOpenAt !== undefined) {
          updates.registration_open_at = String(req.body.registrationOpenAt).trim() || null;
        }
        if (req.body?.registrationCloseAt !== undefined) {
          updates.registration_close_at = String(req.body.registrationCloseAt).trim() || null;
        }
        if (req.body?.venue !== undefined) updates.venue = String(req.body.venue).trim();
        if (req.body?.formatSummary !== undefined) {
          updates.format_summary = String(req.body.formatSummary).trim();
        }
        if (req.body?.timeControl !== undefined) {
          updates.time_control = String(req.body.timeControl).trim();
        }
        if (req.body?.rounds !== undefined) updates.rounds = String(req.body.rounds).trim();
        if (req.body?.rulesText !== undefined) {
          updates.rules_text = String(req.body.rulesText).trim() || null;
        }
        if (req.body?.eligibilityText !== undefined) {
          updates.eligibility_text = String(req.body.eligibilityText).trim() || null;
        }
        if (req.body?.capacity !== undefined) {
          updates.capacity = req.body.capacity ? Number(req.body.capacity) : null;
        }
        if (req.body?.defaultFeeInr !== undefined) {
          updates.default_fee_inr = Math.max(0, Number(req.body.defaultFeeInr) || 0);
        }
        if (req.body?.prizePoolInr !== undefined) {
          updates.prize_pool_inr = Math.max(0, Number(req.body.prizePoolInr) || 0);
        }
        if (req.body?.prizeSummaryNote !== undefined) {
          updates.prize_summary_note = String(req.body.prizeSummaryNote).trim() || null;
        }
        if (Array.isArray(req.body?.sponsors)) {
          updates.sponsors = req.body.sponsors;
        }
        if (req.body?.status !== undefined) {
          const st = String(req.body.status);
          if (!(VALID_TOURNAMENT_STATUSES as readonly string[]).includes(st)) {
            res.status(400).json({ error: 'Invalid tournament status.' });
            return;
          }
          updates.status = st;
        }
        if (typeof req.body?.isPublished === 'boolean') {
          updates.is_published = req.body.isPublished;
        }
        if (typeof req.body?.isFeatured === 'boolean') {
          updates.is_featured = req.body.isFeatured;
        }
        if (typeof req.body?.isArchived === 'boolean') {
          updates.is_archived = req.body.isArchived;
        }
        if (req.body?.posterDataUrl) {
          updates.poster_path = saveTournamentMediaUpload({
            tournamentId: id,
            prefix: 'poster',
            dataUrl: String(req.body.posterDataUrl),
          });
        }
        if (req.body?.galleryAddDataUrl) {
          const newRel = saveTournamentMediaUpload({
            tournamentId: id,
            prefix: 'gallery',
            dataUrl: String(req.body.galleryAddDataUrl),
          });
          const existingFiles = before.galleryUrls
            .map((u) => {
              const name = u.split('/').pop();
              return name ? `data/uploads/tournaments/${id}/${name}` : '';
            })
            .filter(Boolean);
          updates.gallery_paths = [...existingFiles, newRel];
        } else if (req.body?.clearGallery) {
          updates.gallery_paths = [];
        }

        await ckcRepository.updateTournament(id, updates);
        const updated = await ckcRepository.findTournamentById(id);

        await writeAuditLog(req, {
          action: 'tournament.update',
          entityType: 'tournament',
          entityId: id,
          summary: `Updated tournament "${updated?.title ?? before.title}" (${updated?.status ?? before.status}).`,
          previousValue: {
            title: before.title,
            status: before.status,
            venue: before.venue,
            prizePoolInr: before.prizePoolInr,
            isPublished: before.isPublished,
            isArchived: before.isArchived,
          },
          newValue: updates as Record<string, unknown>,
        });

        res.json({ tournament: updated });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update tournament.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/tournaments/:id',
    requireAuth,
    requirePanelPermission('tournaments'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const before = await ckcRepository.findTournamentById(id);
        if (!before) {
          res.status(404).json({ error: 'Tournament not found.' });
          return;
        }
        const regCount = await ckcRepository.countRegistrationsForTournament(id);
        if (regCount > 0) {
          res.status(409).json({
            error: `Safeguard blocked hard delete: ${regCount} registration(s) exist for this tournament. Archive or cancel it instead.`,
          });
          return;
        }
        await ckcRepository.deleteTournament(id);
        await writeAuditLog(req, {
          action: 'tournament.delete',
          entityType: 'tournament',
          entityId: id,
          summary: `Deleted tournament "${before.title}".`,
          previousValue: { title: before.title, status: before.status },
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to delete tournament.',
        });
      }
    }
  );

  app.post(
    '/api/admin/tournaments/:id/categories',
    requireAuth,
    requirePanelPermission('tournaments'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const tournamentId = String(req.params.id);
        const tournament = await ckcRepository.findTournamentById(tournamentId);
        if (!tournament) {
          res.status(404).json({ error: 'Tournament not found.' });
          return;
        }
        const catKey = String(req.body?.categoryKey ?? '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, '_');
        const name = String(req.body?.name ?? '').trim();
        if (!catKey || !name) {
          res.status(400).json({ error: 'Category key and name are required.' });
          return;
        }

        const first = Math.max(0, Number(req.body?.firstPrizeInr ?? 0) || 0);
        const second = Math.max(0, Number(req.body?.secondPrizeInr ?? 0) || 0);
        const third = Math.max(0, Number(req.body?.thirdPrizeInr ?? 0) || 0);
        const catId = `${tournamentId}__${catKey}`;
        const nowIso = new Date().toISOString();

        await ckcRepository.createTournamentCategory({
          id: catId,
          tournament_id: tournamentId,
          category_key: catKey,
          name,
          day_label: String(req.body?.dayLabel ?? 'Day 1').trim(),
          event_date: req.body?.eventDate ? String(req.body.eventDate).trim() : null,
          schedule_text: req.body?.scheduleText ? String(req.body.scheduleText).trim() : null,
          registration_deadline: req.body?.registrationDeadline
            ? String(req.body.registrationDeadline).trim()
            : null,
          entry_fee_inr: Math.max(0, Number(req.body?.entryFeeInr ?? tournament.defaultFeeInr) || 0),
          max_seats: req.body?.maxSeats ? Number(req.body.maxSeats) : null,
          min_age: req.body?.minAge !== undefined && req.body.minAge !== null ? Number(req.body.minAge) : null,
          max_age: req.body?.maxAge !== undefined && req.body.maxAge !== null ? Number(req.body.maxAge) : null,
          eligibility_note: String(req.body?.eligibilityNote ?? 'Eligible players').trim(),
          category_prize_pool_inr: first + second + third,
          first_prize_inr: first,
          second_prize_inr: second,
          third_prize_inr: third,
          merit_recognition: String(
            req.body?.meritRecognition ?? '4th – 10th Place: Medal + Certificate'
          ).trim(),
          is_enabled: true,
          registration_open: true,
          sort_order: tournament.categories.length + 1,
          updated_at: nowIso,
        });

        await writeAuditLog(req, {
          action: 'category.create',
          entityType: 'tournament_category',
          entityId: catId,
          summary: `Added category "${name}" to ${tournament.title}.`,
          newValue: { name, catKey },
        });
        const reloaded = await ckcRepository.findTournamentById(tournamentId);
        const created = reloaded?.categories.find((c) => c.id === catId);
        res.status(201).json({ category: created });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create category.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/tournaments/:id/categories/:catId',
    requireAuth,
    requirePanelPermission('tournaments'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const tournamentId = String(req.params.id);
        const catId = String(req.params.catId);
        const before = await ckcRepository.findTournamentCategoryById(catId);
        if (!before || before.tournament_id !== tournamentId) {
          res.status(404).json({ error: 'Tournament category not found.' });
          return;
        }

        const updates: Parameters<typeof ckcRepository.updateTournamentCategory>[1] = {
          updated_at: new Date().toISOString(),
        };

        if (req.body?.name !== undefined) updates.name = String(req.body.name).trim();
        if (req.body?.dayLabel !== undefined) {
          updates.day_label = String(req.body.dayLabel).trim();
        }
        if (req.body?.eventDate !== undefined) {
          updates.event_date = req.body.eventDate ? String(req.body.eventDate).trim() : null;
        }
        if (req.body?.scheduleText !== undefined) {
          updates.schedule_text = req.body.scheduleText ? String(req.body.scheduleText).trim() : null;
        }
        if (req.body?.registrationDeadline !== undefined) {
          updates.registration_deadline = req.body.registrationDeadline
            ? String(req.body.registrationDeadline).trim()
            : null;
        }
        if (req.body?.entryFeeInr !== undefined) {
          updates.entry_fee_inr = Math.max(0, Number(req.body.entryFeeInr) || 0);
        }
        if (req.body?.maxSeats !== undefined) {
          updates.max_seats = req.body.maxSeats ? Number(req.body.maxSeats) : null;
        }
        if (req.body?.minAge !== undefined) {
          updates.min_age = req.body.minAge !== null && req.body.minAge !== '' ? Number(req.body.minAge) : null;
        }
        if (req.body?.maxAge !== undefined) {
          updates.max_age = req.body.maxAge !== null && req.body.maxAge !== '' ? Number(req.body.maxAge) : null;
        }
        if (req.body?.eligibilityNote !== undefined) {
          updates.eligibility_note = String(req.body.eligibilityNote).trim();
        }
        if (req.body?.meritRecognition !== undefined) {
          updates.merit_recognition = String(req.body.meritRecognition).trim();
        }
        if (typeof req.body?.isEnabled === 'boolean') {
          updates.is_enabled = req.body.isEnabled;
        }
        if (typeof req.body?.registrationOpen === 'boolean') {
          updates.registration_open = req.body.registrationOpen;
        }

        const nextFirst =
          req.body?.firstPrizeInr !== undefined
            ? Math.max(0, Number(req.body.firstPrizeInr) || 0)
            : Number(before.first_prize_inr);
        const nextSecond =
          req.body?.secondPrizeInr !== undefined
            ? Math.max(0, Number(req.body.secondPrizeInr) || 0)
            : Number(before.second_prize_inr);
        const nextThird =
          req.body?.thirdPrizeInr !== undefined
            ? Math.max(0, Number(req.body.thirdPrizeInr) || 0)
            : Number(before.third_prize_inr);

        if (req.body?.firstPrizeInr !== undefined) updates.first_prize_inr = nextFirst;
        if (req.body?.secondPrizeInr !== undefined) updates.second_prize_inr = nextSecond;
        if (req.body?.thirdPrizeInr !== undefined) updates.third_prize_inr = nextThird;

        if (req.body?.categoryPrizePoolInr !== undefined) {
          updates.category_prize_pool_inr = Math.max(
            0,
            Number(req.body.categoryPrizePoolInr) || 0
          );
        } else if (
          req.body?.firstPrizeInr !== undefined ||
          req.body?.secondPrizeInr !== undefined ||
          req.body?.thirdPrizeInr !== undefined
        ) {
          updates.category_prize_pool_inr = nextFirst + nextSecond + nextThird;
        }

        await ckcRepository.updateTournamentCategory(catId, updates);
        const reloaded = await ckcRepository.findTournamentById(tournamentId);
        const updated = reloaded?.categories.find((c) => c.id === catId);

        await writeAuditLog(req, {
          action: 'category.update',
          entityType: 'tournament_category',
          entityId: catId,
          summary: `Updated category "${updated?.name ?? before.name}" (Fee ₹${updated?.entryFeeInr ?? before.entry_fee_inr}).`,
          previousValue: {
            name: before.name,
            entryFeeInr: before.entry_fee_inr,
            firstPrizeInr: before.first_prize_inr,
            secondPrizeInr: before.second_prize_inr,
            thirdPrizeInr: before.third_prize_inr,
            maxSeats: before.max_seats,
            registrationOpen: Boolean(before.registration_open),
            isEnabled: Boolean(before.is_enabled),
          },
          newValue: updates as Record<string, unknown>,
        });

        res.json({ category: updated });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update category.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/registrations/:id/attendance',
    requireAuth,
    requireAnyPanelAccess,
    async (req: AuthenticatedRequest, res) => {
      try {
        const hasPerm =
          req.auth!.role === 'admin' ||
          req.auth!.panelPermissions.includes('tournaments') ||
          req.auth!.panelPermissions.includes('registrations');
        if (!hasPerm) {
          res.status(403).json({
            error: 'Access denied. Requires tournaments or registrations permission.',
          });
          return;
        }

        const regId = String(req.params.id);
        const attendanceStatus =
          req.body?.attendanceStatus !== undefined
            ? String(req.body.attendanceStatus)
            : undefined;
        if (
          attendanceStatus &&
          !['pending', 'present', 'absent'].includes(attendanceStatus)
        ) {
          res.status(400).json({ error: 'Invalid attendanceStatus.' });
          return;
        }
        const isWaitlisted =
          typeof req.body?.isWaitlisted === 'boolean'
            ? req.body.isWaitlisted
            : undefined;

        const ok = await ckcRepository.updateRegistrationAttendance({
          registrationId: regId,
          attendanceStatus,
          isWaitlisted,
        });
        if (!ok) {
          res.status(404).json({ error: 'Registration not found.' });
          return;
        }

        await writeAuditLog(req, {
          action: 'registration.update_attendance',
          entityType: 'registration',
          entityId: regId,
          summary: `Updated attendance/waitlist for registration ${regId}.`,
          newValue: { attendanceStatus, isWaitlisted },
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update attendance.',
        });
      }
    }
  );

  // =========================================================================
  // PHASE 4: PAYMENT & FINANCE CONTROL (LEDGER, EXPENSES, INCOME, REFUNDS)
  // =========================================================================

  app.get(
    '/api/admin/finance',
    requireAuth,
    requirePanelPermission('finance'),
    async (_req, res) => {
      try {
        const overview = await ckcRepository.getFinanceOverview();
        res.json(overview);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load finance overview.',
        });
      }
    }
  );

  app.get(
    '/api/admin/finance/receipts/:filename',
    requireAuth,
    requirePanelPermission('finance'),
    async (req, res) => {
      const safeName = path.basename(String(req.params.filename || ''));
      if (!safeName) {
        res.status(400).json({ error: 'Invalid filename.' });
        return;
      }
      const fullPath = path.resolve(process.cwd(), 'data', 'uploads', 'receipts', safeName);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Receipt file not found.' });
        return;
      }
      res.sendFile(fullPath);
    }
  );

  app.post(
    '/api/admin/finance/expenses',
    requireAuth,
    requirePanelPermission('finance'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const category = String(req.body?.category ?? '').trim();
        const amountInr = Number(req.body?.amountInr);
        const expenseDate = String(req.body?.expenseDate ?? '').trim();
        const description = String(req.body?.description ?? '').trim();
        const vendor = req.body?.vendor ? String(req.body.vendor).trim() : null;
        const tournamentId = req.body?.tournamentId ? String(req.body.tournamentId).trim() : null;
        const paymentMethod = String(req.body?.paymentMethod ?? 'UPI').trim() || 'UPI';
        const paymentStatus = req.body?.paymentStatus === 'unpaid' ? 'unpaid' : 'paid';
        const receiptDataUrl =
          typeof req.body?.receiptDataUrl === 'string' ? req.body.receiptDataUrl.trim() : '';

        if (!category || !description || !expenseDate) {
          res.status(400).json({ error: 'Category, description, and expenseDate are required.' });
          return;
        }
        if (!Number.isFinite(amountInr) || amountInr < 0) {
          res.status(400).json({ error: 'Expense amount must be >= 0.' });
          return;
        }

        const id = `exp_${crypto.randomUUID().slice(0, 10)}`;
        let receiptPath: string | null = null;
        if (receiptDataUrl) {
          receiptPath = saveReceiptUpload({ expenseId: id, dataUrl: receiptDataUrl });
        }

        const nowIso = new Date().toISOString();
        const created = await ckcRepository.createExpense({
          id,
          tournament_id: tournamentId,
          category,
          amount_inr: Math.round(amountInr),
          expense_date: expenseDate,
          description,
          vendor,
          receipt_path: receiptPath,
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          is_archived: false,
          created_by: req.auth!.sub,
          created_at: nowIso,
          updated_at: nowIso,
        });

        await writeAuditLog(req, {
          action: 'finance.create_expense',
          entityType: 'expense',
          entityId: id,
          summary: `Recorded ₹${Math.round(amountInr)} expense (${category}: ${description}).`,
          newValue: {
            category,
            amountInr: Math.round(amountInr),
            paymentStatus,
            tournamentId,
          },
        });

        res.status(201).json({ expense: created });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create expense.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/finance/expenses/:id',
    requireAuth,
    requirePanelPermission('finance'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const before = await ckcRepository.findExpenseById(id);
        if (!before) {
          res.status(404).json({ error: 'Expense voucher not found.' });
          return;
        }

        const updates: Parameters<typeof ckcRepository.updateExpense>[1] = {
          updated_at: new Date().toISOString(),
        };

        if (req.body?.tournamentId !== undefined) {
          updates.tournament_id = req.body.tournamentId
            ? String(req.body.tournamentId).trim()
            : null;
        }
        if (req.body?.category !== undefined) {
          updates.category = String(req.body.category).trim();
        }
        if (req.body?.amountInr !== undefined) {
          const amt = Number(req.body.amountInr);
          if (!Number.isFinite(amt) || amt < 0) {
            res.status(400).json({ error: 'Expense amount must be >= 0.' });
            return;
          }
          updates.amount_inr = Math.round(amt);
        }
        if (req.body?.expenseDate !== undefined) {
          updates.expense_date = String(req.body.expenseDate).trim();
        }
        if (req.body?.description !== undefined) {
          updates.description = String(req.body.description).trim();
        }
        if (req.body?.vendor !== undefined) {
          updates.vendor = req.body.vendor ? String(req.body.vendor).trim() : null;
        }
        if (req.body?.paymentMethod !== undefined) {
          updates.payment_method = String(req.body.paymentMethod).trim();
        }
        if (req.body?.paymentStatus !== undefined) {
          if (!['paid', 'unpaid'].includes(String(req.body.paymentStatus))) {
            res.status(400).json({ error: 'Invalid paymentStatus.' });
            return;
          }
          updates.payment_status = req.body.paymentStatus;
        }
        if (typeof req.body?.isArchived === 'boolean') {
          updates.is_archived = req.body.isArchived;
        }
        if (typeof req.body?.receiptDataUrl === 'string' && req.body.receiptDataUrl.trim()) {
          updates.receipt_path = saveReceiptUpload({
            expenseId: id,
            dataUrl: req.body.receiptDataUrl.trim(),
          });
        }

        const updated = await ckcRepository.updateExpense(id, updates);

        await writeAuditLog(req, {
          action: 'finance.update_expense',
          entityType: 'expense',
          entityId: id,
          summary: `Updated expense voucher ${before.description} (${id}).`,
          previousValue: {
            amountInr: before.amount_inr,
            paymentStatus: before.payment_status,
            isArchived: Boolean(before.is_archived),
          },
          newValue: updates as Record<string, unknown>,
        });

        res.json({ expense: updated });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update expense.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/finance/expenses/:id',
    requireAuth,
    requirePanelPermission('finance'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const existing = await ckcRepository.findExpenseById(id);
        if (!existing) {
          res.status(404).json({ error: 'Expense voucher not found.' });
          return;
        }
        if (existing.payment_status === 'paid') {
          res.status(409).json({
            error:
              'Safeguard: Paid expenses cannot be deleted. Archive the voucher or mark it unpaid first.',
          });
          return;
        }

        await ckcRepository.deleteExpense(id);
        await writeAuditLog(req, {
          action: 'finance.delete_expense',
          entityType: 'expense',
          entityId: id,
          summary: `Deleted unpaid expense "${existing.description}" (₹${existing.amount_inr}).`,
          previousValue: {
            category: existing.category,
            amountInr: existing.amount_inr,
            paymentStatus: existing.payment_status,
          },
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to delete expense.',
        });
      }
    }
  );

  app.post(
    '/api/admin/finance/income',
    requireAuth,
    requirePanelPermission('finance'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const sourceType = String(req.body?.sourceType ?? '') as
          | 'sponsorship'
          | 'academy'
          | 'other';
        const payerName = String(req.body?.payerName ?? '').trim();
        const amountInr = Number(req.body?.amountInr);
        const incomeDate = String(req.body?.incomeDate ?? '').trim();
        const referenceNote = req.body?.referenceNote
          ? String(req.body.referenceNote).trim()
          : null;
        const tournamentId = req.body?.tournamentId
          ? String(req.body.tournamentId).trim()
          : null;
        const paymentMethod = String(req.body?.paymentMethod ?? 'Bank Transfer').trim();
        const status = req.body?.status === 'pending' ? 'pending' : 'received';

        if (!['sponsorship', 'academy', 'other'].includes(sourceType)) {
          res.status(400).json({ error: 'Invalid income sourceType.' });
          return;
        }
        if (!payerName || !incomeDate) {
          res.status(400).json({ error: 'Payer name and incomeDate are required.' });
          return;
        }
        if (!Number.isFinite(amountInr) || amountInr <= 0) {
          res.status(400).json({ error: 'Income amount must be greater than ₹0.' });
          return;
        }

        const id = `inc_${crypto.randomUUID().slice(0, 10)}`;
        const created = await ckcRepository.createFinanceIncome({
          id,
          tournament_id: tournamentId,
          source_type: sourceType,
          payer_name: payerName,
          amount_inr: Math.round(amountInr),
          income_date: incomeDate,
          reference_note: referenceNote,
          payment_method: paymentMethod,
          status,
          created_by: req.auth!.sub,
          created_at: new Date().toISOString(),
        });

        await writeAuditLog(req, {
          action: 'finance.create_income',
          entityType: 'finance_income',
          entityId: id,
          summary: `Recorded ₹${Math.round(amountInr)} ${sourceType} income from ${payerName} (${status}).`,
          newValue: { sourceType, payerName, amountInr: Math.round(amountInr), status, tournamentId },
        });

        res.status(201).json({ income: created });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to create finance income.',
        });
      }
    }
  );

  app.post(
    '/api/admin/finance/refunds',
    requireAuth,
    requirePanelPermission('finance'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const registrationId = String(req.body?.registrationId ?? '').trim();
        const ledgerId = req.body?.ledgerId ? String(req.body.ledgerId).trim() : null;
        const amountInr = Number(req.body?.amountInr);
        const reason = String(req.body?.reason ?? '').trim();

        if (!registrationId || !reason) {
          res.status(400).json({ error: 'registrationId and reason are required.' });
          return;
        }

        const reg = await ckcRepository.findRegistrationById(registrationId);
        if (!reg) {
          res.status(404).json({ error: 'Tournament registration not found.' });
          return;
        }
        if (reg.payment_status !== 'paid_verified') {
          res.status(400).json({
            error: `Safeguard: Only server-verified paid registrations can be refunded (current status: ${reg.payment_status}).`,
          });
          return;
        }
        if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > reg.entry_fee_inr) {
          res.status(400).json({
            error: `Refund amount must be between ₹1 and ₹${reg.entry_fee_inr}.`,
          });
          return;
        }

        const id = `ref_${crypto.randomUUID().slice(0, 10)}`;
        const refund = await ckcRepository.createRefundAndSyncLedger({
          registrationId,
          ledgerId,
          refund: {
            id,
            registration_id: registrationId,
            ledger_id: ledgerId,
            tournament_id: reg.tournament_id,
            amount_inr: Math.round(amountInr),
            reason,
            status: 'processed',
            processed_by: req.auth!.sub,
            created_at: new Date().toISOString(),
          },
        });

        await writeAuditLog(req, {
          action: 'finance.record_refund',
          entityType: 'refund',
          entityId: id,
          summary: `Recorded ₹${Math.round(amountInr)} refund for ${reg.player_name} (${registrationId}).`,
          previousValue: { paymentStatus: reg.payment_status },
          newValue: { paymentStatus: 'refunded', amountInr: Math.round(amountInr), reason },
        });

        res.status(201).json({ ok: true, refund });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to process refund.',
        });
      }
    }
  );

  // =========================================================================
  // PHASE 6: WEBSITE CONTROL CENTER (CMS & SEO) + TARGETED EMAIL CENTER
  // =========================================================================

  app.get('/api/site-config', async (_req, res) => {
    try {
      const state = await ckcRepository.getCmsState();
      res.json({ config: state.published });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load published website configuration.',
      });
    }
  });

  app.get('/api/site-config/media/:filename', (req, res) => {
    const safeFile = path.basename(String(req.params.filename || ''));
    if (!safeFile) {
      res.status(400).json({ error: 'Invalid media filename.' });
      return;
    }
    const fullPath = path.resolve(process.cwd(), 'data', 'uploads', 'cms', safeFile);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'CMS media file not found.' });
      return;
    }
    res.sendFile(fullPath);
  });

  app.get(
    '/api/admin/cms',
    requireAuth,
    requirePanelPermission('cms'),
    async (_req, res) => {
      try {
        const state = await ckcRepository.getCmsState();
        res.json(state);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load CMS settings.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/cms/draft',
    requireAuth,
    requirePanelPermission('cms'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const draftInput = req.body?.draft as SiteCmsConfig | undefined;
        if (!draftInput || typeof draftInput !== 'object') {
          res.status(400).json({ error: 'Valid CMS draft object is required.' });
          return;
        }
        const nextDraft: SiteCmsConfig = { ...draftInput };
        if (
          typeof req.body?.heroBannerDataUrl === 'string' &&
          req.body.heroBannerDataUrl.trim()
        ) {
          const uploadedUrl = saveCmsBannerUpload(req.body.heroBannerDataUrl.trim());
          nextDraft.hero = { ...nextDraft.hero, bannerImageUrl: uploadedUrl };
        }

        const state = await ckcRepository.saveCmsDraft({
          draft: nextDraft,
          updatedBy: req.auth!.sub,
        });

        await writeAuditLog(req, {
          action: 'cms.save_draft',
          entityType: 'site_settings',
          entityId: 'main',
          summary: 'Saved Website Control Center CMS draft changes.',
          newValue: {
            heroTitle: state.draft.hero.headlineHighlight,
            seoTitle: state.draft.seo.metaTitle,
            faqCount: state.draft.faqs.length,
          },
        });

        res.json(state);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to save CMS draft.',
        });
      }
    }
  );

  app.post(
    '/api/admin/cms/publish',
    requireAuth,
    requirePanelPermission('cms'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const before = await ckcRepository.getCmsState();
        const state = await ckcRepository.publishCmsSite(req.auth!.sub);

        await writeAuditLog(req, {
          action: 'cms.publish_site',
          entityType: 'site_settings',
          entityId: 'main',
          summary: 'Published Website Control Center CMS changes to the live website.',
          previousValue: {
            metaTitle: before.published.seo.metaTitle,
            faqCount: before.published.faqs.length,
          },
          newValue: {
            metaTitle: state.published.seo.metaTitle,
            faqCount: state.published.faqs.length,
          },
        });

        res.json(state);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to publish CMS changes.',
        });
      }
    }
  );

  app.post(
    '/api/admin/cms/discard',
    requireAuth,
    requirePanelPermission('cms'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const state = await ckcRepository.discardCmsDraft(req.auth!.sub);
        await writeAuditLog(req, {
          action: 'cms.discard_draft',
          entityType: 'site_settings',
          entityId: 'main',
          summary: 'Discarded unpublished CMS draft changes.',
        });
        res.json(state);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to discard CMS draft.',
        });
      }
    }
  );

  async function resolveEmailRecipients(
    targetGroup: EmailTargetGroup,
    options?: { tournamentId?: string; singleEmail?: string }
  ): Promise<Array<{ email: string; playerName: string; ckcPlayerId: string }>> {
    if (targetGroup === 'single') {
      const single = String(options?.singleEmail ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(single)) return [];
      const user = await ckcRepository.findUserByEmail(single);
      return [
        {
          email: single,
          playerName: user?.full_name ?? 'Chess Player',
          ckcPlayerId: user?.ckc_player_id ?? 'CKC-GUEST',
        },
      ];
    }

    const dedup = new Map<string, { email: string; playerName: string; ckcPlayerId: string }>();
    if (targetGroup === 'all_players') {
      const users = await ckcRepository.listAllUsers();
      for (const u of users) {
        if (u.role === 'player' && u.email) {
          const key = u.email.toLowerCase();
          if (!dedup.has(key)) {
            dedup.set(key, {
              email: key,
              playerName: u.full_name,
              ckcPlayerId: u.ckc_player_id,
            });
          }
        }
      }
      return Array.from(dedup.values());
    }

    if (targetGroup === 'waitlist') {
      const waitlist = await ckcRepository.listAllWaitlist();
      for (const w of waitlist) {
        if (w.email && w.status !== 'cancelled') {
          const key = w.email.toLowerCase();
          if (!dedup.has(key)) {
            dedup.set(key, {
              email: key,
              playerName: w.full_name,
              ckcPlayerId: 'ACADEMY-WAITLIST',
            });
          }
        }
      }
      return Array.from(dedup.values());
    }

    const regs = await ckcRepository.listAllRegistrations();
    const tid = options?.tournamentId?.trim();
    for (const r of regs) {
      if (tid && r.tournament_id !== tid) continue;
      if (!r.email) continue;
      const matches =
        (targetGroup === 'confirmed_players' && r.payment_status === 'paid_verified') ||
        (targetGroup === 'pending_players' && r.payment_status === 'pending_payment') ||
        (targetGroup === 'category_u19' && r.category_id === 'u19' && r.payment_status !== 'cancelled') ||
        (targetGroup === 'category_u15' && r.category_id === 'u15' && r.payment_status !== 'cancelled') ||
        (targetGroup === 'category_u13' && r.category_id === 'u13' && r.payment_status !== 'cancelled') ||
        (targetGroup === 'category_open' && r.category_id === 'open' && r.payment_status !== 'cancelled');
      if (!matches) continue;
      const key = r.email.toLowerCase();
      if (!dedup.has(key)) {
        dedup.set(key, {
          email: key,
          playerName: r.player_name,
          ckcPlayerId: r.ckc_player_id || 'CKC-REG',
        });
      }
    }
    return Array.from(dedup.values());
  }

  app.get(
    '/api/admin/emails',
    requireAuth,
    requirePanelPermission('announcements'),
    async (_req, res) => {
      try {
        const [users, regs, waitlist, campaigns] = await Promise.all([
          ckcRepository.listAllUsers(),
          ckcRepository.listAllRegistrations(),
          ckcRepository.listAllWaitlist(),
          ckcRepository.listEmailCampaigns(50),
        ]);

        const countUnique = (emails: string[]) => new Set(emails.map((e) => e.toLowerCase())).size;
        const activeRegs = regs.filter((r) => r.payment_status !== 'cancelled');

        const recipientCounts = {
          all_players: countUnique(users.filter((u) => u.role === 'player').map((u) => u.email)),
          confirmed_players: countUnique(
            regs.filter((r) => r.payment_status === 'paid_verified').map((r) => r.email)
          ),
          pending_players: countUnique(
            regs.filter((r) => r.payment_status === 'pending_payment').map((r) => r.email)
          ),
          category_u19: countUnique(activeRegs.filter((r) => r.category_id === 'u19').map((r) => r.email)),
          category_u15: countUnique(activeRegs.filter((r) => r.category_id === 'u15').map((r) => r.email)),
          category_u13: countUnique(activeRegs.filter((r) => r.category_id === 'u13').map((r) => r.email)),
          category_open: countUnique(activeRegs.filter((r) => r.category_id === 'open').map((r) => r.email)),
          waitlist: countUnique(waitlist.filter((w) => w.status !== 'cancelled').map((w) => w.email)),
        };

        res.json({
          smtpStatus: {
            configured: serverConfig.zohoSmtp.isConfigured,
            host: serverConfig.zohoSmtp.host,
            port: serverConfig.zohoSmtp.port,
            user: serverConfig.zohoSmtp.user || serverConfig.emails.business,
          },
          recipientCounts,
          templates: CKC_EMAIL_TEMPLATES,
          campaigns,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load email center.',
        });
      }
    }
  );

  app.post(
    '/api/admin/emails/verify-smtp',
    requireAuth,
    requirePanelPermission('announcements'),
    async (_req, res) => {
      try {
        const result = await verifyZohoSmtpConnection();
        res.json(result);
      } catch (err) {
        res.status(500).json({
          configured: serverConfig.zohoSmtp.isConfigured,
          verified: false,
          host: serverConfig.zohoSmtp.host,
          port: serverConfig.zohoSmtp.port,
          user: serverConfig.zohoSmtp.user,
          error: err instanceof Error ? err.message : 'SMTP check failed.',
        });
      }
    }
  );

  app.post(
    '/api/admin/emails/send',
    requireAuth,
    requirePanelPermission('announcements'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const templateKey = String(req.body?.templateKey ?? 'custom') as EmailTemplateKey;
        const targetGroup = String(req.body?.targetGroup ?? 'single') as EmailTargetGroup;
        const tournamentId = req.body?.tournamentId
          ? String(req.body.tournamentId).trim()
          : null;
        const singleEmail = req.body?.singleEmail ? String(req.body.singleEmail).trim() : '';
        const subject = String(req.body?.subject ?? '').trim();
        const bodyText = String(req.body?.bodyText ?? '').trim();
        const confirmRecipientCount = Number(req.body?.confirmRecipientCount ?? -1);

        if (!subject || !bodyText) {
          res.status(400).json({ error: 'Email subject and body are required.' });
          return;
        }

        const recipients = await resolveEmailRecipients(targetGroup, {
          tournamentId: tournamentId ?? undefined,
          singleEmail,
        });
        if (recipients.length === 0) {
          res.status(400).json({ error: 'No valid recipients resolved for this target group.' });
          return;
        }
        if (confirmRecipientCount !== recipients.length) {
          res.status(409).json({
            error: `Safeguard: Expected ${recipients.length} recipient(s), confirmation count was ${confirmRecipientCount}. Please re-confirm the exact recipient count before dispatching.`,
          });
          return;
        }

        let sentCount = 0;
        let failedCount = 0;
        let deliveryStatus: 'sent' | 'partial' | 'stored_smtp_unconfigured' | 'failed' = 'sent';
        let errorSummary: string | null = null;

        if (!serverConfig.zohoSmtp.isConfigured) {
          deliveryStatus = 'stored_smtp_unconfigured';
          errorSummary =
            'Campaign logged; Zoho Mail SMTP credentials (ZOHO_SMTP_USER / ZOHO_SMTP_PASS) are not configured in .env.';
        } else {
          for (const rec of recipients) {
            const personalizedSubject = subject
              .replaceAll('{{player_name}}', rec.playerName)
              .replaceAll('{{ckc_player_id}}', rec.ckcPlayerId);
            const personalizedBody = bodyText
              .replaceAll('{{player_name}}', rec.playerName)
              .replaceAll('{{ckc_player_id}}', rec.ckcPlayerId);

            const formatted = formatCampaignEmail({
              templateKey,
              subject: personalizedSubject,
              bodyText: personalizedBody,
              playerName: rec.playerName,
              ckcPlayerId: rec.ckcPlayerId,
            });

            const mailRes = await sendZohoMailNotification({
              to: rec.email,
              replyTo: serverConfig.emails.business,
              subject: formatted.subject,
              text: formatted.text,
              html: formatted.html,
            });
            if (mailRes.sent) {
              sentCount += 1;
            } else {
              failedCount += 1;
              errorSummary = mailRes.errorMessage ?? 'SMTP dispatch failure';
            }
          }
          if (sentCount === recipients.length) deliveryStatus = 'sent';
          else if (sentCount > 0) deliveryStatus = 'partial';
          else deliveryStatus = 'failed';
        }

        const id = `cmp_${crypto.randomUUID().slice(0, 10)}`;
        const campaign = await ckcRepository.createEmailCampaign({
          id,
          template_key: templateKey,
          target_group: targetGroup,
          tournament_id: tournamentId,
          subject,
          body_text: bodyText,
          recipient_count: recipients.length,
          sent_count: sentCount,
          failed_count: failedCount,
          delivery_status: deliveryStatus,
          recipient_sample: recipients.slice(0, 12).map((r) => r.email),
          error_summary: errorSummary,
          sent_by: req.auth!.sub,
          created_at: new Date().toISOString(),
        });

        await writeAuditLog(req, {
          action: 'email.send_campaign',
          entityType: 'email_campaign',
          entityId: id,
          summary: `Prepared/dispatched "${subject}" (${templateKey}) to ${recipients.length} recipient(s) [${targetGroup}] — ${deliveryStatus}.`,
          newValue: {
            targetGroup,
            recipientCount: recipients.length,
            sentCount,
            failedCount,
            deliveryStatus,
          },
        });

        res.status(201).json({ campaign });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to process email campaign.',
        });
      }
    }
  );

  // =========================================================================
  // PHASE 8: RESULTS, CERTIFICATES & CLUB/SECURITY SETTINGS
  // =========================================================================

  app.get('/api/tournaments/:id/results', async (req, res) => {
    try {
      const results = await ckcRepository.listTournamentResults({
        tournamentId: String(req.params.id),
        onlyPublished: true,
      });
      res.json({ results });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load published results.',
      });
    }
  });

  app.get(
    '/api/admin/results',
    requireAuth,
    requirePanelPermission('certificates'),
    async (req, res) => {
      try {
        const tournamentId =
          typeof req.query.tournamentId === 'string' && req.query.tournamentId.trim()
            ? req.query.tournamentId.trim()
            : undefined;
        const results = await ckcRepository.listTournamentResults({ tournamentId });
        res.json({ results });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load results.',
        });
      }
    }
  );

  app.post(
    '/api/admin/results',
    requireAuth,
    requirePanelPermission('certificates'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const tournamentId = String(req.body?.tournamentId ?? '').trim();
        const categoryKey = String(req.body?.categoryKey ?? '').trim();
        const registrationId = req.body?.registrationId
          ? String(req.body.registrationId).trim()
          : null;
        const ckcPlayerId = req.body?.ckcPlayerId
          ? String(req.body.ckcPlayerId).trim().toUpperCase()
          : null;
        const playerName = String(req.body?.playerName ?? '').trim();
        const rankPosition = Number(req.body?.rankPosition);
        const scorePoints = req.body?.scorePoints
          ? String(req.body.scorePoints).trim()
          : null;
        const notes = req.body?.notes ? String(req.body.notes).trim() : null;

        if (!tournamentId || !categoryKey || playerName.length < 2) {
          res.status(400).json({
            error: 'tournamentId, categoryKey, and playerName are required.',
          });
          return;
        }
        if (!Number.isInteger(rankPosition) || rankPosition < 1 || rankPosition > 500) {
          res.status(400).json({ error: 'rankPosition must be a positive integer.' });
          return;
        }

        const cat = await ckcRepository.findTournamentCategory(tournamentId, categoryKey);
        let defaultCash = 0;
        if (cat) {
          if (rankPosition === 1) defaultCash = cat.first_prize_inr;
          else if (rankPosition === 2) defaultCash = cat.second_prize_inr;
          else if (rankPosition === 3) defaultCash = cat.third_prize_inr;
        }

        const cashPrizeInr =
          req.body?.cashPrizeInr !== undefined && Number.isFinite(Number(req.body.cashPrizeInr))
            ? Math.max(0, Math.round(Number(req.body.cashPrizeInr)))
            : defaultCash;

        const defaultAwardTitle =
          rankPosition <= 3
            ? `${rankPosition === 1 ? '1st' : rankPosition === 2 ? '2nd' : '3rd'} Place — Cash Prize + Medal + Certificate`
            : rankPosition <= 10
              ? `${rankPosition}th Place Merit — Medal + Certificate`
              : 'Official Tournament Participation Certificate';

        const awardTitle = String(req.body?.awardTitle ?? '').trim() || defaultAwardTitle;
        const nowIso = new Date().toISOString();
        const certCode = `CKC-CERT-${new Date().getUTCFullYear()}-${crypto
          .randomBytes(3)
          .toString('hex')
          .toUpperCase()}`;

        const saved = await ckcRepository.upsertTournamentResult({
          id: `res_${crypto.randomUUID().slice(0, 10)}`,
          tournament_id: tournamentId,
          category_key: categoryKey,
          registration_id: registrationId,
          ckc_player_id: ckcPlayerId,
          player_name: playerName,
          rank_position: rankPosition,
          score_points: scorePoints,
          cash_prize_inr: cashPrizeInr,
          award_title: awardTitle,
          certificate_code: certCode,
          is_published: false,
          notes,
          created_by: req.auth!.sub,
          created_at: nowIso,
          updated_at: nowIso,
        });

        await writeAuditLog(req, {
          action: 'results.upsert_rank',
          entityType: 'tournament_result',
          entityId: saved.id,
          summary: `Recorded Rank #${rankPosition} (${playerName}) in ${tournamentId}/${categoryKey}.`,
          newValue: { rankPosition, cashPrizeInr, awardTitle, certificateCode: saved.certificate_code },
        });

        res.status(201).json({ result: saved });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to save tournament result.',
        });
      }
    }
  );

  app.post(
    '/api/admin/results/publish',
    requireAuth,
    requirePanelPermission('certificates'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const tournamentId = String(req.body?.tournamentId ?? '').trim();
        const categoryKey = String(req.body?.categoryKey ?? '').trim();
        const isPublished = Boolean(req.body?.isPublished);

        if (!tournamentId || !categoryKey) {
          res.status(400).json({ error: 'tournamentId and categoryKey are required.' });
          return;
        }

        const existing = await ckcRepository.listTournamentResults({ tournamentId });
        const catRows = existing.filter((r) => r.category_key === categoryKey);
        if (isPublished && catRows.length === 0) {
          res.status(409).json({
            error: 'Safeguard: Enter at least one ranked result before publishing this category.',
          });
          return;
        }

        const count = await ckcRepository.setCategoryResultsPublished({
          tournamentId,
          categoryKey,
          isPublished,
        });

        await writeAuditLog(req, {
          action: isPublished ? 'results.publish_category' : 'results.unpublish_category',
          entityType: 'tournament_result',
          entityId: `${tournamentId}:${categoryKey}`,
          summary: `${isPublished ? 'Published' : 'Unpublished'} ${count} result(s) for ${tournamentId}/${categoryKey}.`,
          newValue: { isPublished, count },
        });

        res.json({ ok: true, count });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to publish category results.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/results/:id',
    requireAuth,
    requirePanelPermission('certificates'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = String(req.params.id);
        const existing = await ckcRepository.findTournamentResultById(id);
        if (!existing) {
          res.status(404).json({ error: 'Result entry not found.' });
          return;
        }
        if (Boolean(existing.is_published)) {
          res.status(409).json({
            error: 'Safeguard: Unpublish category results before deleting a published winner rank.',
          });
          return;
        }

        await ckcRepository.deleteTournamentResult(id);
        await writeAuditLog(req, {
          action: 'results.delete_rank',
          entityType: 'tournament_result',
          entityId: id,
          summary: `Deleted draft result Rank #${existing.rank_position} (${existing.player_name}).`,
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to delete result entry.',
        });
      }
    }
  );

  app.get(
    '/api/admin/settings',
    requireAuth,
    requirePanelPermission('settings'),
    async (_req, res) => {
      try {
        const settings = await ckcRepository.getClubSettings();
        res.json({
          settings,
          diagnostics: {
            storageEngine: ckcRepository.getEngine(),
            hasExplicitJwtSecret: serverConfig.hasExplicitJwtSecret,
            nodeEnv: serverConfig.nodeEnv,
            smtpConfigured: serverConfig.zohoSmtp.isConfigured,
            smtpUser: serverConfig.zohoSmtp.user || serverConfig.emails.business,
            gateways: {
              razorpay: isGatewayConfigured('razorpay'),
              cashfree: isGatewayConfigured('cashfree'),
              phonepe: isGatewayConfigured('phonepe'),
              payu: isGatewayConfigured('payu'),
            },
          },
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to load club settings.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/settings',
    requireAuth,
    requirePanelPermission('settings'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const incoming = req.body?.settings;
        if (!incoming || typeof incoming !== 'object') {
          res.status(400).json({ error: 'Valid settings object is required.' });
          return;
        }
        const saved = await ckcRepository.saveClubSettings({
          settings: incoming,
          updatedBy: req.auth!.sub,
        });
        await writeAuditLog(req, {
          action: 'settings.update_club',
          entityType: 'site_settings',
          entityId: 'club_settings',
          summary: `Updated Club & Registration settings (maintenance=${saved.maintenanceMode}).`,
          newValue: saved as unknown as Record<string, unknown>,
        });
        res.json({
          settings: saved,
          diagnostics: {
            storageEngine: ckcRepository.getEngine(),
            hasExplicitJwtSecret: serverConfig.hasExplicitJwtSecret,
            nodeEnv: serverConfig.nodeEnv,
            smtpConfigured: serverConfig.zohoSmtp.isConfigured,
            smtpUser: serverConfig.zohoSmtp.user || serverConfig.emails.business,
            gateways: {
              razorpay: isGatewayConfigured('razorpay'),
              cashfree: isGatewayConfigured('cashfree'),
              phonepe: isGatewayConfigured('phonepe'),
              payu: isGatewayConfigured('payu'),
            },
          },
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update settings.',
        });
      }
    }
  );

  app.post(
    '/api/admin/settings/change-password',
    requireAuth,
    requireAnyPanelAccess,
    async (req: AuthenticatedRequest, res) => {
      try {
        const currentPassword = String(req.body?.currentPassword ?? '');
        const newPassword = String(req.body?.newPassword ?? '');
        if (!currentPassword || newPassword.length < 8) {
          res.status(400).json({
            error: 'Current password and a new password of at least 8 characters are required.',
          });
          return;
        }
        const user = await ckcRepository.findUserById(req.auth!.sub);
        if (!user || !verifyPassword(currentPassword, user.password_hash)) {
          res.status(401).json({ error: 'Current password is incorrect.' });
          return;
        }
        await ckcRepository.updateUserByAdmin(user.id, {
          password_hash: hashPassword(newPassword),
        });
        await writeAuditLog(req, {
          action: 'auth.change_password',
          entityType: 'user',
          entityId: user.id,
          summary: `Staff user ${user.username ?? user.email} rotated their account password.`,
        });
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to change password.',
        });
      }
    }
  );


  // ─── OTP HELPERS ─────────────────────────────────────────────────────────────

  function generateOtpCode(): string {
    // 6-digit numeric code (100000–999999), cryptographically random
    return String(crypto.randomInt(100000, 1000000));
  }

  function hashOtpCode(code: string): string {
    return crypto.createHash('sha256').update(code).digest('hex');
  }

  function signOtpToken(payload: { email: string; purpose: string }, expiresInSecs: number): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + expiresInSecs;
    const body = Buffer.from(JSON.stringify({ ...payload, exp, iat: Math.floor(Date.now() / 1000) })).toString('base64url');
    const sig = crypto.createHmac('sha256', serverConfig.jwtSecret).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${sig}`;
  }

  function verifyOtpToken(token: string, expectedPurpose: string): { email: string } | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const [header, body, sig] = parts;
      const expectedSig = crypto.createHmac('sha256', serverConfig.jwtSecret).update(`${header}.${body}`).digest('base64url');
      if (sig !== expectedSig) return null;
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { email?: string; purpose?: string; exp?: number };
      if (payload.purpose !== expectedPurpose) return null;
      if (!payload.exp || Date.now() / 1000 > payload.exp) return null;
      if (!payload.email) return null;
      return { email: payload.email };
    } catch {
      return null;
    }
  }

  // ─── REGISTRATION EMAIL VERIFICATION ROUTES ──────────────────────────────────

  app.post('/api/auth/register/send-otp', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      // Block if already registered
      const existing = await ckcRepository.findUserByEmail(email);
      if (existing) {
        res.status(409).json({
          error: 'This email account has already been used. Please sign in or use a different email.',
        });
        return;
      }

      // Enforce resend cooldown
      const latestOtp = await ckcRepository.findLatestEmailOtp(email, 'register_verify');
      if (latestOtp && !latestOtp.consumed_at) {
        const resendAvailable = new Date(latestOtp.resend_available_at).getTime();
        if (Date.now() < resendAvailable) {
          const secondsRemaining = Math.ceil((resendAvailable - Date.now()) / 1000);
          res.status(429).json({
            error: `Please wait before requesting a new code.`,
            resendCooldownSeconds: secondsRemaining,
          });
          return;
        }
      }

      const code = generateOtpCode();
      const codeHash = hashOtpCode(code);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      const resendAvailableAt = new Date(now.getTime() + 2 * 60 * 1000).toISOString();

      await ckcRepository.createEmailOtp({
        id: `otp_${crypto.randomUUID()}`,
        email,
        purpose: 'register_verify',
        code_hash: codeHash,
        expires_at: expiresAt,
        resend_available_at: resendAvailableAt,
        created_at: now.toISOString(),
      });

      const mailPayload = formatOtpVerificationEmail({ purpose: 'register_verify', code, email });
      const mailResult = await sendZohoMailNotification({
        to: email,
        replyTo: serverConfig.emails.business,
        ...mailPayload,
      });
      if (!mailResult.sent) {
        res.status(502).json({
          error: mailResult.errorMessage || 'Failed to send verification email via Zoho SMTP.',
        });
        return;
      }

      res.json({ ok: true, resendCooldownSeconds: 120, mailStatus: mailResult.mailStatus });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send OTP.' });
    }
  });

  app.post('/api/auth/register/verify-otp', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const otp = String(req.body?.otp ?? '').trim();

      if (!email || !otp) {
        res.status(400).json({ error: 'Email and OTP code are required.' });
        return;
      }

      const record = await ckcRepository.findLatestEmailOtp(email, 'register_verify');
      if (!record) {
        res.status(400).json({ error: 'No verification code found. Please request a new code.' });
        return;
      }
      if (record.consumed_at) {
        res.status(400).json({ error: 'This code has already been used. Please request a new one.' });
        return;
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        res.status(400).json({ error: 'This verification code has expired. Please request a new one.' });
        return;
      }
      if (record.attempts >= 5) {
        res.status(400).json({ error: 'Too many incorrect attempts. Please request a new code.' });
        return;
      }

      await ckcRepository.incrementEmailOtpAttempt(record.id);

      const inputHash = hashOtpCode(otp);
      if (inputHash !== record.code_hash) {
        const attemptsLeft = 4 - record.attempts;
        res.status(400).json({ error: `Incorrect verification code. ${attemptsLeft > 0 ? `${attemptsLeft} attempt(s) remaining.` : 'Please request a new code.'}` });
        return;
      }

      await ckcRepository.markEmailOtpVerified(record.id);
      await ckcRepository.consumeEmailOtp(record.id);

      // Issue a short-lived verification token (15 min) the client passes with the full registration form
      const verificationToken = signOtpToken({ email, purpose: 'register_verify' }, 15 * 60);

      res.json({ verified: true, verificationToken });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to verify OTP.' });
    }
  });

  // ─── FORGOT PASSWORD ROUTES ───────────────────────────────────────────────────

  app.post('/api/auth/forgot-password/send-otp', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      // Generic response for security (don't reveal if email exists)
      const userExists = await ckcRepository.findUserByEmail(email);

      // Always enforce cooldown regardless of whether user exists
      const latestOtp = await ckcRepository.findLatestEmailOtp(email, 'password_reset');
      if (latestOtp && !latestOtp.consumed_at) {
        const resendAvailable = new Date(latestOtp.resend_available_at).getTime();
        if (Date.now() < resendAvailable) {
          const secondsRemaining = Math.ceil((resendAvailable - Date.now()) / 1000);
          res.status(429).json({
            error: 'Please wait before requesting a new reset code.',
            resendCooldownSeconds: secondsRemaining,
          });
          return;
        }
      }

      if (!userExists) {
        // Return generic success to avoid user enumeration (don't actually send)
        res.json({ ok: true, resendCooldownSeconds: 120, mailStatus: 'sent_zoho_smtp' });
        return;
      }

      const code = generateOtpCode();
      const codeHash = hashOtpCode(code);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
      const resendAvailableAt = new Date(now.getTime() + 2 * 60 * 1000).toISOString();

      await ckcRepository.createEmailOtp({
        id: `otp_${crypto.randomUUID()}`,
        email,
        purpose: 'password_reset',
        code_hash: codeHash,
        expires_at: expiresAt,
        resend_available_at: resendAvailableAt,
        created_at: now.toISOString(),
      });

      const mailPayload = formatOtpVerificationEmail({ purpose: 'password_reset', code, email });
      const mailResult = await sendZohoMailNotification({
        to: email,
        replyTo: serverConfig.emails.business,
        ...mailPayload,
      });
      if (!mailResult.sent) {
        res.status(502).json({
          error: mailResult.errorMessage || 'Failed to send reset email via Zoho SMTP.',
        });
        return;
      }

      res.json({ ok: true, resendCooldownSeconds: 120, mailStatus: mailResult.mailStatus });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to send reset code.' });
    }
  });

  app.post('/api/auth/forgot-password/verify-otp', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const otp = String(req.body?.otp ?? '').trim();

      if (!email || !otp) {
        res.status(400).json({ error: 'Email and OTP code are required.' });
        return;
      }

      const record = await ckcRepository.findLatestEmailOtp(email, 'password_reset');
      if (!record) {
        res.status(400).json({ error: 'No reset code found. Please request a new code.' });
        return;
      }
      if (record.consumed_at) {
        res.status(400).json({ error: 'This code has already been used. Please request a new one.' });
        return;
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        res.status(400).json({ error: 'This reset code has expired. Please request a new one.' });
        return;
      }
      if (record.attempts >= 5) {
        res.status(400).json({ error: 'Too many incorrect attempts. Please request a new reset code.' });
        return;
      }

      await ckcRepository.incrementEmailOtpAttempt(record.id);

      const inputHash = hashOtpCode(otp);
      if (inputHash !== record.code_hash) {
        const attemptsLeft = 4 - record.attempts;
        res.status(400).json({ error: `Incorrect code. ${attemptsLeft > 0 ? `${attemptsLeft} attempt(s) remaining.` : 'Please request a new reset code.'}` });
        return;
      }

      await ckcRepository.markEmailOtpVerified(record.id);
      await ckcRepository.consumeEmailOtp(record.id);

      // Issue a short-lived reset token (15 min) — only valid for password reset
      const resetToken = signOtpToken({ email, purpose: 'password_reset' }, 15 * 60);

      res.json({ verified: true, resetToken });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to verify reset code.' });
    }
  });

  app.post('/api/auth/forgot-password/reset', async (req, res) => {
    try {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const resetToken = String(req.body?.resetToken ?? '').trim();
      const newPassword = String(req.body?.newPassword ?? '');

      if (!email || !resetToken || !newPassword) {
        res.status(400).json({ error: 'Email, reset token, and new password are required.' });
        return;
      }
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
      }

      const tokenPayload = verifyOtpToken(resetToken, 'password_reset');
      if (!tokenPayload || tokenPayload.email !== email) {
        res.status(401).json({ error: 'Invalid or expired reset token. Please start the reset process again.' });
        return;
      }

      const user = await ckcRepository.findUserByEmail(email);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      await ckcRepository.updateUserByAdmin(user.id, { password_hash: hashPassword(newPassword) });

      res.json({ ok: true, message: 'Password reset successfully. You can now sign in with your new password.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset password.' });
    }
  });

  return app;
}
