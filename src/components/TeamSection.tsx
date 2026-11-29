import React, { useEffect, useState } from 'react';
import { Mail, ShieldCheck, Users } from 'lucide-react';
import { ckcService } from '../services/ckcService';

interface PublicTeamMember {
  id: string;
  fullName: string;
  role: string;
  designation: string | null;
  department: string | null;
  email: string;
  photoUrl: string | null;
}

export const TeamSection: React.FC = () => {
  const [members, setMembers] = useState<PublicTeamMember[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void ckcService
      .getPublicTeam()
      .then((list) => {
        if (active) setMembers(list);
      })
      .catch(() => {
        if (active) setMembers([]);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loaded && members.length === 0) return null;

  return (
    <section id="team" className="border-t border-white/10 bg-transparent py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="font-mono-id inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
            <Users className="h-3.5 w-3.5" /> Leadership &amp; Coaches
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Our Chess Knight Club Team
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-zinc-300">
            Meet the arbiters, coaches, and club directors leading Chess Knight Club operations, academy training, and official tournaments.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => {
            const initials = m.fullName
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <div
                key={m.id}
                className="liquid-glass flex flex-col items-center rounded-2xl p-6 text-center transition-transform hover:-translate-y-0.5"
              >
                <div className="h-24 w-24 overflow-hidden rounded-full border border-white/25 bg-zinc-900 shadow-lg">
                  {m.photoUrl ? (
                    <img
                      src={m.photoUrl}
                      alt={m.fullName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-zinc-200">
                      {initials || 'CKC'}
                    </div>
                  )}
                </div>

                <h3 className="mt-4 font-display text-lg font-bold text-white">
                  {m.fullName}
                </h3>

                <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-0.5 font-mono-id text-[11px] font-semibold text-zinc-200">
                  <ShieldCheck className="h-3 w-3" />
                  {m.designation || m.role.replaceAll('_', ' ')}
                </p>

                {m.department && (
                  <p className="mt-1.5 text-xs text-zinc-400">{m.department}</p>
                )}

                {m.email && (
                  <a
                    href={`mailto:${m.email}`}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{m.email}</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
