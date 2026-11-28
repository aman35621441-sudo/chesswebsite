export type PairingFormat = 'swiss' | 'round_robin' | 'knockout';

export type PairingResult =
  | 'pending'
  | '1-0'
  | '0-1'
  | '0.5-0.5'
  | '1-0F'
  | '0-1F'
  | 'bye';

export interface EngineRegistrationInput {
  id: string;
  playerName: string;
  ckcPlayerId: string | null;
}

export interface EnginePairingInput {
  id: string;
  roundNumber: number;
  boardNumber: number;
  whiteRegistrationId: string | null;
  whitePlayerName: string;
  whiteCkcId: string | null;
  blackRegistrationId: string | null;
  blackPlayerName: string | null;
  blackCkcId: string | null;
  isBye: boolean;
  result: string;
  whitePoints: number;
  blackPoints: number;
}

export interface PlayerStandingRow {
  registrationId: string;
  playerName: string;
  ckcPlayerId: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  byes: number;
  points: number;
  buchholz: number;
  buchholzCut1: number;
  sonnebornBerger: number;
  blackGames: number;
  rank: number;
}

export interface GeneratedBoardPairing {
  boardNumber: number;
  whiteRegistrationId: string;
  whitePlayerName: string;
  whiteCkcId: string | null;
  blackRegistrationId: string | null;
  blackPlayerName: string | null;
  blackCkcId: string | null;
  isBye: boolean;
  result: PairingResult;
  whitePoints: number;
  blackPoints: number;
}

export function resultToPoints(result: PairingResult): { white: number; black: number } {
  switch (result) {
    case '1-0':
    case '1-0F':
    case 'bye':
      return { white: 1, black: 0 };
    case '0-1':
    case '0-1F':
      return { white: 0, black: 1 };
    case '0.5-0.5':
      return { white: 0.5, black: 0.5 };
    default:
      return { white: 0, black: 0 };
  }
}

export function computeCategoryStandings(
  registrations: EngineRegistrationInput[],
  pairings: EnginePairingInput[]
): PlayerStandingRow[] {
  const map = new Map<
    string,
    {
      registrationId: string;
      playerName: string;
      ckcPlayerId: string | null;
      played: number;
      wins: number;
      draws: number;
      losses: number;
      byes: number;
      points: number;
      blackGames: number;
      opponents: Array<{ oppId: string; scoreEarned: number }>;
    }
  >();

  for (const reg of registrations) {
    map.set(reg.id, {
      registrationId: reg.id,
      playerName: reg.playerName,
      ckcPlayerId: reg.ckcPlayerId,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      byes: 0,
      points: 0,
      blackGames: 0,
      opponents: [],
    });
  }

  for (const p of pairings) {
    if (p.result === 'pending') continue;
    const w = p.whiteRegistrationId ? map.get(p.whiteRegistrationId) : undefined;
    const b = p.blackRegistrationId ? map.get(p.blackRegistrationId) : undefined;

    if (p.isBye || p.result === 'bye' || !p.blackRegistrationId) {
      if (w) {
        w.byes += 1;
        w.wins += 1;
        w.played += 1;
        w.points += Number(p.whitePoints || 1);
      }
      continue;
    }

    const wp = Number(p.whitePoints);
    const bp = Number(p.blackPoints);

    if (w) {
      w.played += 1;
      w.points += wp;
      if (wp === 1) w.wins += 1;
      else if (wp === 0.5) w.draws += 1;
      else w.losses += 1;
      if (b) w.opponents.push({ oppId: b.registrationId, scoreEarned: wp });
    }
    if (b) {
      b.played += 1;
      b.blackGames += 1;
      b.points += bp;
      if (bp === 1) b.wins += 1;
      else if (bp === 0.5) b.draws += 1;
      else b.losses += 1;
      if (w) b.opponents.push({ oppId: w.registrationId, scoreEarned: bp });
    }
  }

  const rows: PlayerStandingRow[] = Array.from(map.values()).map((entry) => {
    const oppScores = entry.opponents.map((o) => map.get(o.oppId)?.points ?? 0);
    const buchholz = oppScores.reduce((s, v) => s + v, 0);
    const minOpp = oppScores.length >= 2 ? Math.min(...oppScores) : 0;
    const buchholzCut1 = oppScores.length >= 2 ? buchholz - minOpp : buchholz;
    const sonnebornBerger = entry.opponents.reduce((s, o) => {
      const oppPts = map.get(o.oppId)?.points ?? 0;
      return s + oppPts * o.scoreEarned;
    }, 0);

    return {
      registrationId: entry.registrationId,
      playerName: entry.playerName,
      ckcPlayerId: entry.ckcPlayerId,
      played: entry.played,
      wins: entry.wins,
      draws: entry.draws,
      losses: entry.losses,
      byes: entry.byes,
      points: Number(entry.points.toFixed(2)),
      buchholz: Number(buchholz.toFixed(2)),
      buchholzCut1: Number(buchholzCut1.toFixed(2)),
      sonnebornBerger: Number(sonnebornBerger.toFixed(2)),
      blackGames: entry.blackGames,
      rank: 0,
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
    if (b.buchholzCut1 !== a.buchholzCut1) return b.buchholzCut1 - a.buchholzCut1;
    if (b.sonnebornBerger !== a.sonnebornBerger) return b.sonnebornBerger - a.sonnebornBerger;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.blackGames !== a.blackGames) return b.blackGames - a.blackGames;
    return a.playerName.localeCompare(b.playerName);
  });

  rows.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return rows;
}

function chooseColours(
  aId: string,
  bId: string,
  colourBalance: Map<string, number>,
  lastColour: Map<string, 'W' | 'B'>
): [string, string] {
  const balA = colourBalance.get(aId) ?? 0; // positive = more whites
  const balB = colourBalance.get(bId) ?? 0;
  if (balA !== balB) {
    return balA < balB ? [aId, bId] : [bId, aId];
  }
  const lastA = lastColour.get(aId);
  const lastB = lastColour.get(bId);
  if (lastA === 'W' && lastB !== 'W') return [bId, aId];
  if (lastB === 'W' && lastA !== 'W') return [aId, bId];
  return [aId, bId];
}

export function generateRoundPairings(params: {
  format: PairingFormat;
  roundNumber: number;
  registrations: EngineRegistrationInput[];
  previousPairings: EnginePairingInput[];
}): GeneratedBoardPairing[] {
  const { format, roundNumber, registrations, previousPairings } = params;
  if (registrations.length === 0) return [];

  const standings = computeCategoryStandings(registrations, previousPairings);
  const regMap = new Map(registrations.map((r) => [r.id, r]));

  const playedPairs = new Set<string>();
  const hadBye = new Set<string>();
  const colourBalance = new Map<string, number>();
  const lastColour = new Map<string, 'W' | 'B'>();

  for (const p of previousPairings) {
    if (p.isBye && p.whiteRegistrationId) {
      hadBye.add(p.whiteRegistrationId);
      continue;
    }
    if (p.whiteRegistrationId && p.blackRegistrationId) {
      const pairKey = [p.whiteRegistrationId, p.blackRegistrationId].sort().join('::');
      playedPairs.add(pairKey);
      colourBalance.set(p.whiteRegistrationId, (colourBalance.get(p.whiteRegistrationId) ?? 0) + 1);
      colourBalance.set(p.blackRegistrationId, (colourBalance.get(p.blackRegistrationId) ?? 0) - 1);
      lastColour.set(p.whiteRegistrationId, 'W');
      lastColour.set(p.blackRegistrationId, 'B');
    }
  }

  if (format === 'round_robin') {
    const list: Array<EngineRegistrationInput | null> = [...registrations];
    if (list.length % 2 === 1) list.push(null);
    const n = list.length;
    const rot = [...list];
    const steps = (roundNumber - 1) % (n - 1);
    for (let s = 0; s < steps; s++) {
      const last = rot.pop()!;
      rot.splice(1, 0, last);
    }
    const boards: GeneratedBoardPairing[] = [];
    let boardNo = 1;
    for (let i = 0; i < n / 2; i++) {
      const p1 = rot[i];
      const p2 = rot[n - 1 - i];
      if (!p1 && !p2) continue;
      if (!p1 || !p2) {
        const active = (p1 ?? p2)!;
        boards.push({
          boardNumber: boardNo++,
          whiteRegistrationId: active.id,
          whitePlayerName: active.playerName,
          whiteCkcId: active.ckcPlayerId,
          blackRegistrationId: null,
          blackPlayerName: null,
          blackCkcId: null,
          isBye: true,
          result: 'bye',
          whitePoints: 1,
          blackPoints: 0,
        });
      } else {
        const swap = (i === 0 ? roundNumber % 2 === 0 : i % 2 === 1);
        const w = swap ? p2 : p1;
        const b = swap ? p1 : p2;
        boards.push({
          boardNumber: boardNo++,
          whiteRegistrationId: w.id,
          whitePlayerName: w.playerName,
          whiteCkcId: w.ckcPlayerId,
          blackRegistrationId: b.id,
          blackPlayerName: b.playerName,
          blackCkcId: b.ckcPlayerId,
          isBye: false,
          result: 'pending',
          whitePoints: 0,
          blackPoints: 0,
        });
      }
    }
    return boards;
  }

  if (format === 'knockout') {
    let poolIds: string[] = [];
    if (roundNumber === 1) {
      poolIds = registrations.map((r) => r.id);
    } else {
      const prevRound = Math.max(...previousPairings.map((p) => p.roundNumber), 0);
      const prevBoards = previousPairings
        .filter((p) => p.roundNumber === prevRound)
        .sort((a, b) => a.boardNumber - b.boardNumber);
      for (const b of prevBoards) {
        if (b.isBye || b.result === '1-0' || b.result === '1-0F' || b.result === 'bye') {
          if (b.whiteRegistrationId) poolIds.push(b.whiteRegistrationId);
        } else if (b.result === '0-1' || b.result === '0-1F') {
          if (b.blackRegistrationId) poolIds.push(b.blackRegistrationId);
        } else if (b.whiteRegistrationId) {
          poolIds.push(b.whiteRegistrationId);
        }
      }
    }
    const boards: GeneratedBoardPairing[] = [];
    let boardNo = 1;
    for (let i = 0; i < poolIds.length; i += 2) {
      const p1 = regMap.get(poolIds[i]);
      const p2 = i + 1 < poolIds.length ? regMap.get(poolIds[i + 1]) : undefined;
      if (!p1) continue;
      if (!p2) {
        boards.push({
          boardNumber: boardNo++,
          whiteRegistrationId: p1.id,
          whitePlayerName: p1.playerName,
          whiteCkcId: p1.ckcPlayerId,
          blackRegistrationId: null,
          blackPlayerName: null,
          blackCkcId: null,
          isBye: true,
          result: 'bye',
          whitePoints: 1,
          blackPoints: 0,
        });
      } else {
        const [wId, bId] = chooseColours(p1.id, p2.id, colourBalance, lastColour);
        const w = regMap.get(wId)!;
        const b = regMap.get(bId)!;
        boards.push({
          boardNumber: boardNo++,
          whiteRegistrationId: w.id,
          whitePlayerName: w.playerName,
          whiteCkcId: w.ckcPlayerId,
          blackRegistrationId: b.id,
          blackPlayerName: b.playerName,
          blackCkcId: b.ckcPlayerId,
          isBye: false,
          result: 'pending',
          whitePoints: 0,
          blackPoints: 0,
        });
      }
    }
    return boards;
  }

  // Swiss pairing: sort by standings, assign BYE to lowest-ranked without prior BYE if odd
  const orderedIds = standings.map((s) => s.registrationId);
  let byeId: string | null = null;
  if (orderedIds.length % 2 === 1) {
    for (let i = orderedIds.length - 1; i >= 0; i--) {
      if (!hadBye.has(orderedIds[i])) {
        byeId = orderedIds[i];
        orderedIds.splice(i, 1);
        break;
      }
    }
    if (!byeId) {
      byeId = orderedIds.pop() ?? null;
    }
  }

  const unpaired = [...orderedIds];
  const boards: GeneratedBoardPairing[] = [];
  let boardNo = 1;

  while (unpaired.length >= 2) {
    const firstId = unpaired.shift()!;
    let oppIdx = unpaired.findIndex(
      (candId) => !playedPairs.has([firstId, candId].sort().join('::'))
    );
    if (oppIdx === -1) oppIdx = 0; // fallback if all remaining have played
    const secondId = unpaired.splice(oppIdx, 1)[0];

    const [wId, bId] = chooseColours(firstId, secondId, colourBalance, lastColour);
    const w = regMap.get(wId)!;
    const b = regMap.get(bId)!;
    boards.push({
      boardNumber: boardNo++,
      whiteRegistrationId: w.id,
      whitePlayerName: w.playerName,
      whiteCkcId: w.ckcPlayerId,
      blackRegistrationId: b.id,
      blackPlayerName: b.playerName,
      blackCkcId: b.ckcPlayerId,
      isBye: false,
      result: 'pending',
      whitePoints: 0,
      blackPoints: 0,
    });
  }

  if (byeId) {
    const byePlayer = regMap.get(byeId)!;
    boards.push({
      boardNumber: boardNo++,
      whiteRegistrationId: byePlayer.id,
      whitePlayerName: byePlayer.playerName,
      whiteCkcId: byePlayer.ckcPlayerId,
      blackRegistrationId: null,
      blackPlayerName: null,
      blackCkcId: null,
      isBye: true,
      result: 'bye',
      whitePoints: 1,
      blackPoints: 0,
    });
  }

  return boards;
}
