import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { AuditLogRow } from '../../types/ckc';

interface AdminAuditLogsViewProps {
  logs: AuditLogRow[];
}

export const AdminAuditLogsView: React.FC<AdminAuditLogsViewProps> = ({ logs }) => {
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string>('');

  const entityTypes = useMemo(() => {
    const set = new Set(logs.map((l) => l.entity_type));
    return ['all', ...Array.from(set)];
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (entityFilter !== 'all' && log.entity_type !== entityFilter) return false;
      if (!q) return true;
      return (
        log.actor_name.toLowerCase().includes(q) ||
        (log.actor_username ?? '').toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        (log.entity_id ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, entityFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, record ID, summary..."
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-72 rounded-xl px-3.5 py-2 text-xs"
          />
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            {entityTypes.map((type) => (
              <option key={type} value={type} className="bg-[#F9FAFB] text-[#101828]">
                {type === 'all' ? 'All Records' : type}
              </option>
            ))}
          </select>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1 font-mono-id text-[11px] text-[#475467]">
          <ShieldAlert className="h-3.5 w-3.5 text-[#101828]" />
          Immutable Server Audit Trail ({filtered.length})
        </span>
      </div>

      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] text-[11px] uppercase text-[#667085]">
            <tr>
              <th className="px-4 py-3">Date &amp; Time</th>
              <th className="px-4 py-3">Staff / Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Affected Record</th>
              <th className="px-4 py-3">Summary</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0]">
            {filtered.map((log) => {
              const isOpen = expandedId === log.id;
              const hasDiff = Boolean(log.previous_value || log.new_value);
              return (
                <React.Fragment key={log.id}>
                  <tr className="hover:bg-white/[0.04]">
                    <td className="whitespace-nowrap px-4 py-3 font-mono-id text-[11px] text-[#475467]">
                      {new Date(log.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#101828]">{log.actor_name}</p>
                      <p className="font-mono-id text-[10px] uppercase text-[#667085]">
                        {log.actor_username ? `@${log.actor_username} • ` : ''}
                        {log.actor_role}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-id rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[10px] font-semibold text-[#101828]">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-id text-[11px] text-[#475467]">
                      {log.entity_type}
                      {log.entity_id ? `:${log.entity_id.slice(0, 14)}` : ''}
                    </td>
                    <td className="max-w-md px-4 py-3 text-[#344054]">{log.summary}</td>
                    <td className="px-4 py-3">
                      {hasDiff ? (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? '' : log.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                        >
                          {isOpen ? 'Hide' : 'Diff'}
                          {isOpen ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#667085]">—</span>
                      )}
                    </td>
                  </tr>
                  {isOpen && hasDiff && (
                    <tr className="bg-[#F9FAFB]">
                      <td colSpan={6} className="px-4 py-3">
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                            <p className="font-mono-id text-[10px] uppercase text-[#667085]">
                              Previous Value
                            </p>
                            <pre className="mt-1 overflow-x-auto font-mono-id text-[11px] text-[#475467]">
                              {log.previous_value
                                ? JSON.stringify(log.previous_value, null, 2)
                                : '—'}
                            </pre>
                          </div>
                          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3">
                            <p className="font-mono-id text-[10px] uppercase text-[#475467]">
                              New Value
                            </p>
                            <pre className="mt-1 overflow-x-auto font-mono-id text-[11px] text-[#101828]">
                              {log.new_value
                                ? JSON.stringify(log.new_value, null, 2)
                                : '—'}
                            </pre>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#667085]">
                  No matching audit log records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
