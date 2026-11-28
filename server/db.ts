import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { serverConfig } from './config.ts';

let dbInstance: DatabaseSync | null = null;

function ensureColumns(db: DatabaseSync): void {
  const userCols = new Set(
    (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name)
  );

  const userAdditions: [string, string][] = [
    ['username', 'TEXT'],
    ['first_name', 'TEXT'],
    ['last_name', 'TEXT'],
    ['father_name', 'TEXT'],
    ['mother_name', 'TEXT'],
    ['date_of_birth', 'TEXT'],
    ['aadhaar_masked', 'TEXT'],
    ['aadhaar_hash', 'TEXT'],
    ['district', 'TEXT'],
    ['state', 'TEXT'],
    ['address', 'TEXT'],
    ['photo_path', 'TEXT'],
    ['aadhaar_photo_path', 'TEXT'],
    ['agreed_to_club_terms', 'INTEGER NOT NULL DEFAULT 0'],
    ['agreed_at', 'TEXT'],
    ['panel_permissions', "TEXT NOT NULL DEFAULT '[]'"],
    ['is_active', 'INTEGER NOT NULL DEFAULT 1'],
    ['department', 'TEXT'],
    ['designation', 'TEXT'],
    ['admin_notes', 'TEXT'],
  ];

  for (const [col, definition] of userAdditions) {
    if (!userCols.has(col)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${col} ${definition};`);
    }
  }

  const inqCols = new Set(
    (db.prepare('PRAGMA table_info(inquiries)').all() as { name: string }[]).map((c) => c.name)
  );
  if (!inqCols.has('status')) {
    db.exec("ALTER TABLE inquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'new';");
  }
  if (!inqCols.has('admin_note')) {
    db.exec('ALTER TABLE inquiries ADD COLUMN admin_note TEXT;');
  }

  const regCols = new Set(
    (db.prepare('PRAGMA table_info(tournament_registrations)').all() as { name: string }[]).map((c) => c.name)
  );
  if (!regCols.has('attendance_status')) {
    db.exec("ALTER TABLE tournament_registrations ADD COLUMN attendance_status TEXT NOT NULL DEFAULT 'pending';");
  }
  if (!regCols.has('is_waitlisted')) {
    db.exec('ALTER TABLE tournament_registrations ADD COLUMN is_waitlisted INTEGER NOT NULL DEFAULT 0;');
  }
  if (!regCols.has('registration_status')) {
    db.exec("ALTER TABLE tournament_registrations ADD COLUMN registration_status TEXT NOT NULL DEFAULT 'pending';");
  }
  if (!regCols.has('admin_notes')) {
    db.exec('ALTER TABLE tournament_registrations ADD COLUMN admin_notes TEXT;');
  }

  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_aadhaar_hash_unique ON users (aadhaar_hash) WHERE aadhaar_hash IS NOT NULL;'
  );
  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_unique ON users (username) WHERE username IS NOT NULL;'
  );
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbDir = path.dirname(serverConfig.dbPath);
  fs.mkdirSync(dbDir, { recursive: true });

  const db = new DatabaseSync(serverConfig.dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE,
      full_name TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      father_name TEXT,
      mother_name TEXT,
      date_of_birth TEXT,
      aadhaar_masked TEXT,
      aadhaar_hash TEXT UNIQUE,
      district TEXT,
      state TEXT,
      address TEXT,
      photo_path TEXT,
      aadhaar_photo_path TEXT,
      agreed_to_club_terms INTEGER NOT NULL DEFAULT 0,
      agreed_at TEXT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT,
      city TEXT,
      birth_year INTEGER,
      role TEXT NOT NULL DEFAULT 'player',
      panel_permissions TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      department TEXT,
      designation TEXT,
      admin_notes TEXT,
      ckc_player_id TEXT NOT NULL UNIQUE,
      player_id_status TEXT NOT NULL DEFAULT 'verified',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS player_id_sequences (
      year INTEGER PRIMARY KEY,
      last_seq INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tournament_registrations (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      ckc_player_id TEXT,
      tournament_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      entry_fee_inr INTEGER NOT NULL,
      player_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL,
      preferred_gateway TEXT NOT NULL,
      order_id TEXT,
      payment_id TEXT,
      payment_status TEXT NOT NULL DEFAULT 'pending_payment',
      verification_mode TEXT NOT NULL DEFAULT 'awaiting_gateway_credentials',
      attendance_status TEXT NOT NULL DEFAULT 'pending',
      is_waitlisted INTEGER NOT NULL DEFAULT 0,
      registration_status TEXT NOT NULL DEFAULT 'pending',
      admin_notes TEXT,
      created_at TEXT NOT NULL,
      verified_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tournaments (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE,
      title TEXT NOT NULL,
      season_label TEXT,
      description TEXT NOT NULL,
      organizer TEXT NOT NULL DEFAULT 'Chess Knight Club',
      contact_email TEXT,
      contact_phone TEXT,
      poster_path TEXT,
      gallery_paths TEXT NOT NULL DEFAULT '[]',
      start_date_label TEXT NOT NULL,
      start_date_iso TEXT NOT NULL,
      registration_open_at TEXT,
      registration_close_at TEXT,
      venue TEXT NOT NULL DEFAULT 'To be confirmed',
      format_summary TEXT NOT NULL,
      time_control TEXT NOT NULL DEFAULT 'To be confirmed',
      rounds TEXT NOT NULL DEFAULT 'To be confirmed',
      rules_text TEXT,
      eligibility_text TEXT,
      capacity INTEGER,
      default_fee_inr INTEGER NOT NULL DEFAULT 300,
      prize_pool_inr INTEGER NOT NULL DEFAULT 0,
      prize_summary_note TEXT,
      sponsors TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'upcoming',
      is_published INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tournament_categories (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL,
      category_key TEXT NOT NULL,
      name TEXT NOT NULL,
      day_label TEXT NOT NULL,
      event_date TEXT,
      schedule_text TEXT,
      registration_deadline TEXT,
      entry_fee_inr INTEGER NOT NULL,
      max_seats INTEGER,
      min_age INTEGER,
      max_age INTEGER,
      eligibility_note TEXT NOT NULL,
      category_prize_pool_inr INTEGER NOT NULL DEFAULT 0,
      first_prize_inr INTEGER NOT NULL DEFAULT 0,
      second_prize_inr INTEGER NOT NULL DEFAULT 0,
      third_prize_inr INTEGER NOT NULL DEFAULT 0,
      merit_recognition TEXT NOT NULL DEFAULT '4th – 10th Place: Medal + Certificate (no cash prize)',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      registration_open INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE (tournament_id, category_key),
      FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tournaments_status ON tournaments (status, is_published, is_archived);
    CREATE INDEX IF NOT EXISTS idx_tournament_categories_tid ON tournament_categories (tournament_id, sort_order);

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      tournament_id TEXT,
      category TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      expense_date TEXT NOT NULL,
      description TEXT NOT NULL,
      vendor TEXT,
      receipt_path TEXT,
      payment_method TEXT NOT NULL DEFAULT 'UPI',
      payment_status TEXT NOT NULL DEFAULT 'paid',
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS finance_income (
      id TEXT PRIMARY KEY,
      tournament_id TEXT,
      source_type TEXT NOT NULL,
      payer_name TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      income_date TEXT NOT NULL,
      reference_note TEXT,
      payment_method TEXT NOT NULL DEFAULT 'Bank Transfer',
      status TEXT NOT NULL DEFAULT 'received',
      created_by TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS refunds (
      id TEXT PRIMARY KEY,
      registration_id TEXT NOT NULL,
      ledger_id TEXT,
      tournament_id TEXT,
      amount_inr INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'processed',
      processed_by TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (registration_id) REFERENCES tournament_registrations(id) ON DELETE CASCADE,
      FOREIGN KEY (ledger_id) REFERENCES finance_ledger(id) ON DELETE SET NULL,
      FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_tid ON expenses (tournament_id);
    CREATE INDEX IF NOT EXISTS idx_finance_income_tid ON finance_income (tournament_id);
    CREATE INDEX IF NOT EXISTS idx_refunds_reg_id ON refunds (registration_id);

    CREATE TABLE IF NOT EXISTS site_settings (
      id TEXT PRIMARY KEY,
      draft_config TEXT NOT NULL DEFAULT '{}',
      published_config TEXT NOT NULL DEFAULT '{}',
      updated_by TEXT,
      updated_at TEXT NOT NULL,
      published_by TEXT,
      published_at TEXT,
      FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (published_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS email_campaigns (
      id TEXT PRIMARY KEY,
      template_key TEXT NOT NULL,
      target_group TEXT NOT NULL,
      tournament_id TEXT,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      recipient_count INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      delivery_status TEXT NOT NULL,
      recipient_sample TEXT NOT NULL DEFAULT '[]',
      error_summary TEXT,
      sent_by TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE SET NULL,
      FOREIGN KEY (sent_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_email_campaigns_created_at ON email_campaigns (created_at DESC);

    CREATE TABLE IF NOT EXISTS tournament_results (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL,
      category_key TEXT NOT NULL,
      registration_id TEXT,
      ckc_player_id TEXT,
      player_name TEXT NOT NULL,
      rank_position INTEGER NOT NULL,
      score_points TEXT,
      cash_prize_inr INTEGER NOT NULL DEFAULT 0,
      award_title TEXT NOT NULL,
      certificate_code TEXT UNIQUE NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (tournament_id, category_key, rank_position),
      FOREIGN KEY (tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
      FOREIGN KEY (registration_id) REFERENCES tournament_registrations(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tournament_results_tid_cat
      ON tournament_results (tournament_id, category_key, rank_position);

    CREATE TABLE IF NOT EXISTS email_otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      resend_available_at TEXT NOT NULL,
      verified_at TEXT,
      consumed_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_email_otps_lookup
      ON email_otps (email, purpose, created_at DESC);

    CREATE TABLE IF NOT EXISTS finance_ledger (
      id TEXT PRIMARY KEY,
      registration_id TEXT NOT NULL,
      gateway TEXT NOT NULL,
      order_id TEXT NOT NULL,
      payment_id TEXT,
      amount_inr INTEGER NOT NULL,
      status TEXT NOT NULL,
      verified_by_server INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (registration_id) REFERENCES tournament_registrations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS academy_waitlist (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      city TEXT,
      program_id TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'waitlisted',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      organization TEXT,
      category TEXT NOT NULL,
      target_mailbox TEXT NOT NULL,
      message TEXT NOT NULL,
      mail_status TEXT NOT NULL,
      mail_error TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      admin_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      date_label TEXT NOT NULL,
      status_tag TEXT NOT NULL,
      summary TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '[]',
      created_by TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      actor_username TEXT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      summary TEXT NOT NULL,
      previous_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user_id ON audit_logs (actor_user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS academy_courses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'Beginner',
      description TEXT NOT NULL DEFAULT '',
      duration_weeks INTEGER NOT NULL DEFAULT 4,
      sessions_count INTEGER NOT NULL DEFAULT 12,
      fee_inr INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_batches (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      name TEXT NOT NULL,
      coach_name TEXT NOT NULL,
      coach_email TEXT,
      coach_user_id TEXT,
      schedule_text TEXT NOT NULL DEFAULT 'Mon / Wed / Fri • 6:00 PM IST',
      start_date TEXT,
      end_date TEXT,
      max_seats INTEGER NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'active',
      rtmp_ingest_url TEXT,
      rtmp_stream_key TEXT,
      playback_url TEXT,
      live_status TEXT NOT NULL DEFAULT 'offline',
      live_topic TEXT,
      live_notes TEXT,
      live_started_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_enrollments (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      user_id TEXT,
      ckc_player_id TEXT,
      student_name TEXT NOT NULL,
      student_email TEXT NOT NULL,
      student_phone TEXT,
      enrollment_status TEXT NOT NULL DEFAULT 'active',
      payment_status TEXT NOT NULL DEFAULT 'pending',
      enrolled_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_attendance (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      enrollment_id TEXT NOT NULL,
      session_date TEXT NOT NULL,
      session_topic TEXT,
      status TEXT NOT NULL DEFAULT 'present',
      notes TEXT,
      marked_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_modules (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_lessons (
      id TEXT PRIMARY KEY,
      module_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      lesson_type TEXT NOT NULL DEFAULT 'video',
      objective TEXT NOT NULL DEFAULT '',
      content_text TEXT NOT NULL DEFAULT '',
      video_url TEXT,
      pgn_text TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      sort_order INTEGER NOT NULL DEFAULT 1,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_lesson_progress (
      id TEXT PRIMARY KEY,
      enrollment_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      completed_at TEXT NOT NULL,
      UNIQUE (enrollment_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS academy_assignments (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      instructions TEXT NOT NULL DEFAULT '',
      pgn_or_puzzle TEXT,
      due_date TEXT,
      max_marks INTEGER NOT NULL DEFAULT 10,
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_submissions (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      enrollment_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      student_email TEXT NOT NULL,
      submission_text TEXT NOT NULL DEFAULT '',
      pgn_text TEXT,
      marks_awarded INTEGER,
      coach_feedback TEXT,
      status TEXT NOT NULL DEFAULT 'submitted',
      submitted_at TEXT NOT NULL,
      graded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS academy_puzzles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      motif TEXT NOT NULL DEFAULT 'fork',
      fen TEXT NOT NULL,
      solution_move TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 10,
      hint TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_puzzle_attempts (
      id TEXT PRIMARY KEY,
      puzzle_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      ckc_player_id TEXT,
      solved INTEGER NOT NULL DEFAULT 0,
      points_earned INTEGER NOT NULL DEFAULT 0,
      attempted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_library (
      id TEXT PRIMARY KEY,
      course_id TEXT,
      title TEXT NOT NULL,
      resource_type TEXT NOT NULL DEFAULT 'pdf',
      url TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_quizzes (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      is_final_exam INTEGER NOT NULL DEFAULT 0,
      passing_pct INTEGER NOT NULL DEFAULT 60,
      questions_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_quiz_attempts (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL,
      enrollment_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      score_pct INTEGER NOT NULL DEFAULT 0,
      passed INTEGER NOT NULL DEFAULT 0,
      answers_json TEXT NOT NULL DEFAULT '[]',
      attempted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_coupons (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value INTEGER NOT NULL DEFAULT 10,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS academy_certificates (
      id TEXT PRIMARY KEY,
      enrollment_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      user_id TEXT,
      ckc_player_id TEXT,
      student_name TEXT NOT NULL,
      course_title TEXT NOT NULL,
      certificate_code TEXT UNIQUE NOT NULL,
      issued_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS academy_reviews (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      review_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  ensureColumns(db);

  dbInstance = db;
  return db;
}

export function allocateNextCkcPlayerId(db: DatabaseSync, year = 2026): string {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db
      .prepare('SELECT last_seq FROM player_id_sequences WHERE year = ?')
      .get(year) as { last_seq: number } | undefined;

    const nextSeq = existing ? existing.last_seq + 1 : 1;

    if (existing) {
      db.prepare('UPDATE player_id_sequences SET last_seq = ? WHERE year = ?').run(
        nextSeq,
        year
      );
    } else {
      db.prepare(
        'INSERT INTO player_id_sequences (year, last_seq) VALUES (?, ?)'
      ).run(year, nextSeq);
    }

    db.exec('COMMIT;');
    return `CKC-${year}-${String(nextSeq).padStart(6, '0')}`;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
