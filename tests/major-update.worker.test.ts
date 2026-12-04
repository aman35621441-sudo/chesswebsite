import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';

import worker from '../worker/index.ts';
import { handleAdminApi } from '../worker/admin.ts';
import { handleAdminPushApi, handleAppPushApi } from '../worker/pushNotifications.ts';
import { handleArbiterAndSeatingApi } from '../worker/arbiterAndSeating.ts';
import { handleTeamConnectApi } from '../worker/teamConnect.ts';

type TableMap = Record<string, Array<Record<string, unknown>>>;

function createInMemorySupabase(seed: Partial<TableMap> = {}): SupabaseClient {
  const tables: TableMap = {
    users: [],
    tournaments: [],
    tournament_categories: [],
    tournament_registrations: [],
    tournament_rounds: [],
    tournament_pairings: [],
    tournament_incidents: [],
    tournament_coupons: [],
    site_settings: [],
    audit_logs: [],
    email_otps: [],
    finance_income: [],
    expenses: [],
    refunds: [],
    ...seed,
  };

  const makeMissingErr = (tableName: string) => ({
    data: null,
    error: { code: '42P01', message: `relation "public.${tableName}" does not exist` },
  });

  const sb = {
    from(tableName: string) {
      let rowsFilter: Array<(r: Record<string, unknown>) => boolean> = [];
      let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
      let payload: unknown = null;
      let conflictCol = 'id';
      let selectCols = '*';
      let wantSingle = false;
      let wantMaybeSingle = false;
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;

      const exec = async (): Promise<{ data: unknown; error: { code?: string; message: string } | null }> => {
        if (!(tableName in tables)) {
          return makeMissingErr(tableName);
        }
        const list = tables[tableName]!;

        // Simulate exact production schema rule: tournaments has registration_close_at, NOT registration_closes_at
        if (tableName === 'tournaments' && selectCols.includes('registration_closes_at')) {
          return {
            data: null,
            error: { code: '42703', message: 'column tournaments.registration_closes_at does not exist' },
          };
        }

        if (op === 'insert') {
          const items = Array.isArray(payload) ? payload : [payload];
          const inserted = items.map((item) => ({ ...(item as Record<string, unknown>) }));
          list.push(...inserted);
          const out = wantSingle || wantMaybeSingle ? inserted[0] ?? null : inserted;
          return { data: out, error: null };
        }

        if (op === 'upsert') {
          const items = Array.isArray(payload) ? payload : [payload];
          const upserted: Array<Record<string, unknown>> = [];
          for (const rawItem of items) {
            const item = { ...(rawItem as Record<string, unknown>) };
            const idx = list.findIndex((r) => r[conflictCol] === item[conflictCol]);
            if (idx >= 0) {
              list[idx] = { ...list[idx], ...item };
              upserted.push(list[idx]!);
            } else {
              list.push(item);
              upserted.push(item);
            }
          }
          const out = wantSingle || wantMaybeSingle ? upserted[0] ?? null : upserted;
          return { data: out, error: null };
        }

        if (op === 'update') {
          const matched: Array<Record<string, unknown>> = [];
          for (let i = 0; i < list.length; i += 1) {
            if (rowsFilter.every((fn) => fn(list[i]!))) {
              list[i] = { ...list[i], ...(payload as Record<string, unknown>) };
              matched.push(list[i]!);
            }
          }
          const out = wantSingle || wantMaybeSingle ? matched[0] ?? null : matched;
          return { data: out, error: null };
        }

        if (op === 'delete') {
          const remaining = list.filter((r) => !rowsFilter.every((fn) => fn(r)));
          tables[tableName] = remaining;
          return { data: null, error: null };
        }

        let res = list.filter((r) => rowsFilter.every((fn) => fn(r)));
        if (orderCol) {
          res = [...res].sort((a, b) => {
            const va = String(a[orderCol!] ?? '');
            const vb = String(b[orderCol!] ?? '');
            return orderAsc ? va.localeCompare(vb) : vb.localeCompare(va);
          });
        }
        if (limitCount != null) res = res.slice(0, limitCount);
        if (wantSingle || wantMaybeSingle) {
          return { data: res[0] ?? null, error: null };
        }
        return { data: res, error: null };
      };

      const chain: Record<string, unknown> = {
        select(cols = '*') {
          selectCols = cols;
          return chain;
        },
        insert(data: unknown) {
          op = 'insert';
          payload = data;
          return chain;
        },
        upsert(data: unknown, opts?: { onConflict?: string }) {
          op = 'upsert';
          payload = data;
          if (opts?.onConflict) conflictCol = opts.onConflict;
          return chain;
        },
        update(data: unknown) {
          op = 'update';
          payload = data;
          return chain;
        },
        delete() {
          op = 'delete';
          return chain;
        },
        eq(col: string, val: unknown) {
          rowsFilter.push((r) => r[col] === val);
          return chain;
        },
        neq(col: string, val: unknown) {
          rowsFilter.push((r) => r[col] !== val);
          return chain;
        },
        in(col: string, vals: unknown[]) {
          rowsFilter.push((r) => vals.includes(r[col]));
          return chain;
        },
        is(col: string, val: unknown) {
          rowsFilter.push((r) => (val === null ? r[col] == null : r[col] === val));
          return chain;
        },
        lte(col: string, val: unknown) {
          rowsFilter.push((r) => String(r[col] ?? '') <= String(val));
          return chain;
        },
        or(expr: string) {
          const parts = expr.split(',').map((p) => {
            const [col, cmp, ...rest] = p.split('.');
            return { col: col!, cmp: cmp!, val: rest.join('.') };
          });
          rowsFilter.push((r) =>
            parts.some((p) => (p.cmp === 'eq' ? String(r[p.col] ?? '') === p.val : false))
          );
          return chain;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderCol = col;
          orderAsc = opts?.ascending !== false;
          return chain;
        },
        limit(n: number) {
          limitCount = n;
          return chain;
        },
        single() {
          wantSingle = true;
          return exec();
        },
        maybeSingle() {
          wantMaybeSingle = true;
          return exec();
        },
        then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
          return exec().then(onFulfilled, onRejected);
        },
      };
      return chain;
    },
  };

  return sb as unknown as SupabaseClient;
}

test('Phase 1 & Security: worker export valid + Push Notifications enforce staff RBAC', async () => {
  assert.equal(typeof worker.fetch, 'function');

  const sb = createInMemorySupabase({
    users: [
      { id: 'usr_player', email: 'p@test.in', full_name: 'Player One', role: 'player', panel_permissions: [], is_active: true, ckc_player_id: 'CKC-2026-00001' },
      { id: 'usr_admin', email: 'a@test.in', full_name: 'Admin User', role: 'admin', panel_permissions: ['announcements', 'tournaments'], is_active: true },
    ],
    tournaments: [
      { id: 'mind-masters-open-s2', slug: 'mind-masters-open-s2', title: 'Mind Masters S2', status: 'registration_open', is_published: true, is_archived: false },
    ],
    tournament_registrations: [],
  });

  // Player blocked from Admin Push API
  const deniedPush = await handleAdminPushApi({
    request: new Request('https://ckc.test/api/admin/push-notifications'),
    path: '/api/admin/push-notifications',
    method: 'GET',
    sb,
    auth: { sub: 'usr_player', email: 'p@test.in', role: 'player', panelPermissions: [] },
  });
  assert.equal(deniedPush?.status, 403);

  // Admin can create draft push & register player token + deliver to inbox
  await handleAppPushApi({
    request: new Request('https://ckc.test/api/app/push/register', {
      method: 'POST',
      body: JSON.stringify({ pushToken: 'ExponentPushToken[test123]', platform: 'android' }),
    }),
    path: '/api/app/push/register',
    method: 'POST',
    sb,
    auth: { sub: 'usr_player', email: 'p@test.in', role: 'player' },
  });

  const draftRes = await handleAdminPushApi({
    request: new Request('https://ckc.test/api/admin/push-notifications', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'draft',
        title: 'Round 1 Alert',
        message: 'Check seating now',
        targetSegment: 'players_not_registered',
        targetParams: { tournamentId: 'mind-masters-open-s2' },
      }),
    }),
    path: '/api/admin/push-notifications',
    method: 'POST',
    sb,
    auth: { sub: 'usr_admin', email: 'a@test.in', role: 'admin', panelPermissions: ['announcements'] },
  });
  assert.equal(draftRes?.status, 201);
});

test('Phase 3 & 4: Arbiter Control + Physical Tables QR + Collision & Mismatch Guards', async () => {
  const sb = createInMemorySupabase({
    tournaments: [{ id: 'tour_1', title: 'CKC Grand Prix', rounds: '5' }],
    tournament_categories: [{ id: 'cat_open', tournament_id: 'tour_1', category_key: 'open', name: 'Open' }],
    tournament_registrations: [
      { id: 'reg_1', player_name: 'White Player', ckc_player_id: 'CKC-2026-00011', tournament_id: 'tour_1', category_id: 'open', payment_status: 'paid_verified', registration_status: 'approved', is_waitlisted: false },
      { id: 'reg_2', player_name: 'Black Player', ckc_player_id: 'CKC-2026-00012', tournament_id: 'tour_1', category_id: 'open', payment_status: 'paid_verified', registration_status: 'approved', is_waitlisted: false },
    ],
    tournament_rounds: [
      { id: 'rnd_1', tournament_id: 'tour_1', category_key: 'open', round_number: 1, format: 'swiss', status: 'paired', is_published: true },
    ],
    tournament_pairings: [
      {
        id: 'pair_1',
        round_id: 'rnd_1',
        tournament_id: 'tour_1',
        category_key: 'open',
        round_number: 1,
        board_number: 1,
        white_registration_id: 'reg_1',
        white_player_name: 'White Player',
        white_ckc_id: 'CKC-2026-00011',
        black_registration_id: 'reg_2',
        black_player_name: 'Black Player',
        black_ckc_id: 'CKC-2026-00012',
        is_bye: false,
        result: 'pending',
        white_points: 0,
        black_points: 0,
      },
    ],
  });

  const adminAuth = { sub: 'usr_arb', email: 'arb@ckc.in', role: 'admin', panelPermissions: ['tournaments'] };
  const playerAuth = { sub: 'usr_p', email: 'p@ckc.in', role: 'player', panelPermissions: [] };

  // Non-arbiter rejected
  const playerBlocked = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/admin/tournaments/tour_1/tables/generate', { method: 'POST', body: JSON.stringify({ count: 5 }) }),
    path: '/api/admin/tournaments/tour_1/tables/generate',
    method: 'POST',
    url: new URL('https://ckc.test/api/admin/tournaments/tour_1/tables/generate'),
    sb,
    auth: playerAuth,
  });
  assert.equal(playerBlocked?.status, 403);

  // Generate 4 permanent physical tables
  const genRes = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/admin/tournaments/tour_1/tables/generate', {
      method: 'POST',
      body: JSON.stringify({ count: 4, hallZone: 'Hall A' }),
    }),
    path: '/api/admin/tournaments/tour_1/tables/generate',
    method: 'POST',
    url: new URL('https://ckc.test/api/admin/tournaments/tour_1/tables/generate'),
    sb,
    auth: adminAuth,
  });
  assert.equal(genRes?.status, 201);
  const genData = (await genRes!.json()) as { tables: Array<{ id: string; qrPayload: string }> };
  assert.equal(genData.tables.length, 4);
  const t1 = genData.tables[0]!;

  // Allocate Round 1 pairings to tables
  const allocRes = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/admin/tournaments/tour_1/allocate-tables', {
      method: 'POST',
      body: JSON.stringify({ roundId: 'rnd_1', notifyPlayers: false }),
    }),
    path: '/api/admin/tournaments/tour_1/allocate-tables',
    method: 'POST',
    url: new URL('https://ckc.test/api/admin/tournaments/tour_1/allocate-tables'),
    sb,
    auth: adminAuth,
  });
  assert.equal(allocRes?.status, 200);

  // Scan Table 001 QR token
  const resolveRes = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/staff/table-qr/resolve', {
      method: 'POST',
      body: JSON.stringify({ qrCode: t1.qrPayload }),
    }),
    path: '/api/staff/table-qr/resolve',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/table-qr/resolve'),
    sb,
    auth: adminAuth,
  });
  assert.equal(resolveRes?.status, 200);
  const resolved = (await resolveRes!.json()) as { scanKind: string; pairing: { id: string } };
  assert.equal(resolved.scanKind, 'table_qr');
  assert.equal(resolved.pairing.id, 'pair_1');

  // Verify wrong player scanned for White seat is rejected with 409 mismatch
  const mismatchRes = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/staff/table-qr/verify-seating', {
      method: 'POST',
      body: JSON.stringify({
        tableId: t1.id,
        pairingId: 'pair_1',
        roundId: 'rnd_1',
        side: 'white',
        scannedPlayerCode: 'CKC-2026-00012', // This is Black Player!
      }),
    }),
    path: '/api/staff/table-qr/verify-seating',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/table-qr/verify-seating'),
    sb,
    auth: adminAuth,
  });
  assert.equal(mismatchRes?.status, 409);

  // Correct player passes verification & result submission succeeds
  const okVerify = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/staff/table-qr/verify-seating', {
      method: 'POST',
      body: JSON.stringify({
        tableId: t1.id,
        pairingId: 'pair_1',
        roundId: 'rnd_1',
        side: 'white',
        scannedPlayerCode: 'CKC-2026-00011',
      }),
    }),
    path: '/api/staff/table-qr/verify-seating',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/table-qr/verify-seating'),
    sb,
    auth: adminAuth,
  });
  assert.equal(okVerify?.status, 200);

  const subRes = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/staff/table-qr/submit-result', {
      method: 'POST',
      body: JSON.stringify({
        tableId: t1.id,
        pairingId: 'pair_1',
        roundId: 'rnd_1',
        result: '1-0',
      }),
    }),
    path: '/api/staff/table-qr/submit-result',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/table-qr/submit-result'),
    sb,
    auth: adminAuth,
  });
  assert.equal(subRes?.status, 200);

  // Attempting to alter an already-submitted result without arbiter correction reason fails cleanly (409)
  const noReasonChange = await handleArbiterAndSeatingApi({
    request: new Request('https://ckc.test/api/staff/table-qr/submit-result', {
      method: 'POST',
      body: JSON.stringify({
        tableId: t1.id,
        pairingId: 'pair_1',
        roundId: 'rnd_1',
        result: '0-1',
      }),
    }),
    path: '/api/staff/table-qr/submit-result',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/table-qr/submit-result'),
    sb,
    auth: adminAuth,
  });
  assert.equal(noReasonChange?.status, 409);
});

test('Phase 6 Security: CKC Team Connect strictly blocks player accounts across messages, media & calls', async () => {
  const secret = crypto.randomBytes(16).toString('hex');
  const sb = createInMemorySupabase({
    users: [
      { id: 'usr_player', email: 'player@ckc.in', full_name: 'Regular Player', role: 'player', panel_permissions: [], is_active: true },
      { id: 'usr_staff', email: 'arb@ckc.in', full_name: 'Arbiter Official', role: 'tournament_manager', panel_permissions: ['tournaments'], is_active: true, designation: 'Chief Arbiter' },
    ],
  });

  // 1. Player blocked from workspace, sending messages, downloading media, starting calls
  for (const [path, method] of [
    ['/api/staff/connect/workspace', 'GET'],
    ['/api/staff/connect/messages', 'POST'],
    ['/api/staff/connect/media/med_123', 'GET'],
    ['/api/staff/connect/calls/start', 'POST'],
  ] as const) {
    const res = await handleTeamConnectApi({
      request: new Request(`https://ckc.test${path}`, {
        method,
        body: method === 'POST' ? JSON.stringify({ bodyText: 'leak', callType: 'audio' }) : undefined,
      }),
      path,
      method,
      url: new URL(`https://ckc.test${path}`),
      sb,
      auth: { sub: 'usr_player', email: 'player@ckc.in', role: 'player', panelPermissions: [] },
      jwtSecret: secret,
    });
    assert.equal(res?.status, 403, `Player MUST be blocked (403) on ${method} ${path}`);
  }

  // 2. Authorized staff can post message, react, start call cleanly
  const sendRes = await handleTeamConnectApi({
    request: new Request('https://ckc.test/api/staff/connect/messages', {
      method: 'POST',
      body: JSON.stringify({ bodyText: 'Floor ready for Round 2', messageType: 'text' }),
    }),
    path: '/api/staff/connect/messages',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/connect/messages'),
    sb,
    auth: { sub: 'usr_staff', email: 'arb@ckc.in', role: 'tournament_manager', panelPermissions: ['tournaments'] },
    jwtSecret: secret,
  });
  assert.equal(sendRes?.status, 201);

  const callRes = await handleTeamConnectApi({
    request: new Request('https://ckc.test/api/staff/connect/calls/start', {
      method: 'POST',
      body: JSON.stringify({ callType: 'video' }),
    }),
    path: '/api/staff/connect/calls/start',
    method: 'POST',
    url: new URL('https://ckc.test/api/staff/connect/calls/start'),
    sb,
    auth: { sub: 'usr_staff', email: 'arb@ckc.in', role: 'tournament_manager', panelPermissions: ['tournaments'] },
    jwtSecret: secret,
  });
  assert.equal(callRes?.status, 201);
});

test('Phase 1 & 5: Offline payment verification + strict password lock on staff player editor', async () => {
  const sb = createInMemorySupabase({
    users: [
      {
        id: 'usr_player_1',
        email: 'player1@ckc.in',
        full_name: 'Junior Chess Player',
        role: 'player',
        panel_permissions: [],
        is_active: true,
        ckc_player_id: 'CKC-2026-00055',
      },
    ],
    tournament_registrations: [
      {
        id: 'reg_off_1',
        user_id: 'usr_player_1',
        tournament_id: 'mind-masters-open-s2',
        category_id: 'open',
        category_name: 'Open Category',
        entry_fee_inr: 400,
        player_name: 'Junior Chess Player',
        email: 'player1@ckc.in',
        phone: '9876543210',
        city: 'Agra',
        preferred_gateway: 'offline',
        payment_status: 'pending_payment',
        registration_status: 'pending',
        verification_mode: 'offline_pending',
        admin_notes: '',
      },
    ],
  });

  const staffCtx = {
    sb,
    smtp: { host: 'smtp.zoho.in', port: 465, user: '', pass: '' },
    auth: {
      sub: 'usr_staff',
      email: 'staff@ckc.in',
      role: 'tournament_manager',
      panelPermissions: ['players', 'registrations', 'finance'],
    },
    hashPassword: (p: string) => `hash:${p}`,
    verifyPassword: (p: string, h: string) => h === `hash:${p}`,
    verifyToken: () => null,
    sanitizeUser: (r: Record<string, unknown>) => ({
      id: r.id,
      email: r.email,
      fullName: r.full_name,
      role: r.role,
    }),
    allocateCkcId: async () => 'CKC-2026-00099',
  };

  // 1. Staff recording offline cash payment succeeds
  const payRes = await handleAdminApi({
    ...staffCtx,
    request: new Request('https://ckc.test/api/admin/registrations/reg_off_1/offline-payment', {
      method: 'POST',
      body: JSON.stringify({
        amountInr: 400,
        paymentMethod: 'cash',
        transactionReference: 'CASH-RECT-01',
        verificationStatus: 'paid_verified',
        autoApproveRegistration: true,
      }),
    }),
    path: '/api/admin/registrations/reg_off_1/offline-payment',
    method: 'POST',
    url: new URL('https://ckc.test/api/admin/registrations/reg_off_1/offline-payment'),
  });
  assert.equal(payRes.status, 200);

  // 2. Duplicate offline verification without allowUpdate is prevented cleanly (409)
  const dupPayRes = await handleAdminApi({
    ...staffCtx,
    request: new Request('https://ckc.test/api/admin/registrations/reg_off_1/offline-payment', {
      method: 'POST',
      body: JSON.stringify({
        amountInr: 400,
        paymentMethod: 'cash',
        transactionReference: 'CASH-RECT-02',
        verificationStatus: 'paid_verified',
      }),
    }),
    path: '/api/admin/registrations/reg_off_1/offline-payment',
    method: 'POST',
    url: new URL('https://ckc.test/api/admin/registrations/reg_off_1/offline-payment'),
  });
  assert.equal(dupPayRes.status, 409);

  // 3. Attempting to modify a player password via staff PATCH endpoint is blocked with 403
  const pwdBlockRes = await handleAdminApi({
    ...staffCtx,
    request: new Request('https://ckc.test/api/admin/players/usr_player_1', {
      method: 'PATCH',
      body: JSON.stringify({ phone: '9999999999', password: 'OverridePassword123' }),
    }),
    path: '/api/admin/players/usr_player_1',
    method: 'PATCH',
    url: new URL('https://ckc.test/api/admin/players/usr_player_1'),
  });
  assert.equal(pwdBlockRes.status, 403);
});
