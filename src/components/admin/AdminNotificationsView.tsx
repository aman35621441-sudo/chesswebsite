import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Clock,
  CreditCard,
  GraduationCap,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { AdminPushNotificationsView } from './AdminPushNotificationsView';
import {
  AdminInquiryRow,
  AdminOverviewResponse,
  AdminRegistrationRow,
  AdminWaitlistRow,
  AuditLogRow,
} from '../../types/ckc';

interface AdminNotificationsViewProps {
  overview: AdminOverviewResponse | null;
  canAccess: (perm: string) => boolean;
  onNavigate: (subPath: string) => void;
}

type AlertCategory = 'all' | 'payments' | 'inquiries' | 'waitlist' | 'system';

interface NotificationItem {
  id: string;
  category: Exclude<AlertCategory, 'all'>;
  title: string;
  detail: string;
  timeIso: string;
  targetPath: string;
  badge: string;
}

export const AdminNotificationsView: React.FC<AdminNotificationsViewProps> = ({
  overview,
  canAccess,
  onNavigate,
}) => {
  const [viewTab, setViewTab] = useState<'push' | 'alerts'>('push');
  const [filter, setFilter] = useState<AlertCategory>('all');
  const [tournamentsList, setTournamentsList] = useState<import('../../types/ckc').ManagedTournament[]>([]);
  const [toastMsg, setToastMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [regs, setRegs] = useState<AdminRegistrationRow[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiryRow[]>([]);
  const [waitlist, setWaitlist] = useState<AdminWaitlistRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const [r, i, w, l] = await Promise.all([
        canAccess('registrations') ? ckcService.adminApi.getRegistrations().catch(() => []) : Promise.resolve([]),
        canAccess('inquiries') ? ckcService.adminApi.getInquiries().catch(() => []) : Promise.resolve([]),
        canAccess('academy') ? ckcService.adminApi.getWaitlist().catch(() => []) : Promise.resolve([]),
        canAccess('audit_logs') ? ckcService.adminApi.getAuditLogs(25).catch(() => []) : Promise.resolve([]),
      ]);
      setRegs(r);
      setInquiries(i);
      setWaitlist(w);
      setLogs(l);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAlerts();
    if (canAccess('announcements') || canAccess('marketing') || canAccess('tournaments')) {
      void ckcService.adminApi.getTournaments().then(setTournamentsList).catch(() => undefined);
    }
  }, []);

  const items = useMemo<NotificationItem[]>(() => {
    const out: NotificationItem[] = [];
    for (const r of regs.filter((x) => x.payment_status === 'pending_payment').slice(0, 15)) {
      out.push({
        id: `pay_${r.id}`,
        category: 'payments',
        title: `Pending Entry Payment: ${r.player_name}`,
        detail: `${r.category_name} • ₹${r.entry_fee_inr} • Order ${r.order_id}`,
        timeIso: r.created_at,
        targetPath: '/registrations',
        badge: 'Payment',
      });
    }
    for (const inq of inquiries.filter((x) => x.status === 'new').slice(0, 15)) {
      out.push({
        id: `inq_${inq.id}`,
        category: 'inquiries',
        title: `New Inquiry from ${inq.name}`,
        detail: `${inq.category} • ${inq.message.slice(0, 90)}`,
        timeIso: inq.created_at,
        targetPath: '/inquiries',
        badge: 'Inquiry',
      });
    }
    for (const w of waitlist.slice(0, 10)) {
      out.push({
        id: `wait_${w.id}`,
        category: 'waitlist',
        title: `Academy Waitlist: ${w.full_name}`,
        detail: `${w.program_id} • ${w.email}`,
        timeIso: w.created_at,
        targetPath: '/academy',
        badge: 'Academy',
      });
    }
    for (const l of logs.slice(0, 15)) {
      out.push({
        id: `log_${l.id}`,
        category: 'system',
        title: `${l.action} (${l.entity_type})`,
        detail: `${l.actor_name} • ${l.summary}`,
        timeIso: l.created_at,
        targetPath: '/audit-logs',
        badge: 'Audit',
      });
    }
    return out.sort((a, b) => new Date(b.timeIso).getTime() - new Date(a.timeIso).getTime());
  }, [regs, inquiries, waitlist, logs]);

  const filtered = filter === 'all' ? items : items.filter((i) => i.category === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Notifications &amp; Communication Centre
          </h2>
          <p className="text-xs text-zinc-400">
            Custom mobile app push notifications, scheduled alerts, and live operational triggers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewTab('push')}
            className={`rounded-full px-4 py-2 text-xs font-bold ${
              viewTab === 'push'
                ? 'bg-amber-400 text-black'
                : 'border border-white/20 text-zinc-300 hover:text-white'
            }`}
          >
            Push Composer &amp; History
          </button>
          <button
            type="button"
            onClick={() => setViewTab('alerts')}
            className={`rounded-full px-4 py-2 text-xs font-bold ${
              viewTab === 'alerts'
                ? 'bg-white text-black'
                : 'border border-white/20 text-zinc-300 hover:text-white'
            }`}
          >
            Operational Feed
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
          {toastMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          {errMsg}
        </div>
      )}

      {viewTab === 'push' ? (
        <AdminPushNotificationsView
          tournaments={tournamentsList}
          onToast={(m) => {
            setErrMsg('');
            setToastMsg(m);
            window.setTimeout(() => setToastMsg(''), 5000);
          }}
          onError={(m) => setErrMsg(m)}
        />
      ) : (
        <>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void loadAlerts()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:border-white/50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Feed
        </button>
      </div>

      {/* Summary Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="liquid-glass rounded-xl p-4 text-xs">
          <CreditCard className="h-4 w-4 text-amber-300" />
          <p className="mt-2 font-mono-id text-lg font-bold text-white">
            {overview?.metrics.pendingRegistrations ?? 0}
          </p>
          <p className="text-zinc-400">Pending Payments</p>
        </div>
        <div className="liquid-glass rounded-xl p-4 text-xs">
          <MessageSquare className="h-4 w-4 text-sky-300" />
          <p className="mt-2 font-mono-id text-lg font-bold text-white">
            {overview?.metrics.totalInquiries ?? 0}
          </p>
          <p className="text-zinc-400">Total Inquiries</p>
        </div>
        <div className="liquid-glass rounded-xl p-4 text-xs">
          <GraduationCap className="h-4 w-4 text-emerald-300" />
          <p className="mt-2 font-mono-id text-lg font-bold text-white">
            {overview?.metrics.totalWaitlist ?? 0}
          </p>
          <p className="text-zinc-400">Academy Waitlist</p>
        </div>
        <div className="liquid-glass rounded-xl p-4 text-xs">
          <Activity className="h-4 w-4 text-zinc-300" />
          <p className="mt-2 font-mono-id text-lg font-bold text-white">{logs.length}</p>
          <p className="text-zinc-400">Recent Audit Events</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'payments', 'inquiries', 'waitlist', 'system'] as AlertCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
              filter === cat
                ? 'bg-white text-black'
                : 'border border-white/15 bg-black/40 text-zinc-300 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Alert List */}
      <div className="liquid-glass divide-y divide-white/10 rounded-2xl">
        {loading ? (
          <div className="p-8 text-center text-xs text-zinc-400">Loading alerts...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-400">
            <Bell className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
            No alerts in this category.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs hover:bg-white/[0.02]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono-id rounded-full border border-white/20 px-2 py-0.5 text-[10px] uppercase text-zinc-300">
                    {item.badge}
                  </span>
                  <p className="truncate font-semibold text-white">{item.title}</p>
                </div>
                <p className="mt-1 truncate text-zinc-400">{item.detail}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-zinc-500">
                  <Clock className="h-3 w-3" />
                  {new Date(item.timeIso).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(item.targetPath)}
                className="shrink-0 rounded-full border border-white/25 px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10"
              >
                Open →
              </button>
            </div>
          ))
        )}
      </div>
        </>
      )}
    </div>
  );
};
