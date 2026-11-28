import React, { useEffect, useState } from 'react';
import { Cpu, RotateCcw, RefreshCw } from 'lucide-react';
import { ckcService } from '../services/ckcService';

interface InteractiveChessboardProps {
  initialFen?: string;
  onMovePlayed?: (uciMove: string) => void;
}

const PIECE_UNICODE: Record<string, string> = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function parseFenBoard(fen: string): (string | null)[][] {
  const boardPart = (fen || START_FEN).split(' ')[0];
  const rows = boardPart.split('/');
  const grid: (string | null)[][] = [];
  for (let r = 0; r < 8; r++) {
    const row: (string | null)[] = [];
    const str = rows[r] || '8';
    for (const ch of str) {
      if (/\d/.test(ch)) {
        for (let i = 0; i < Number(ch); i++) row.push(null);
      } else {
        row.push(ch);
      }
    }
    while (row.length < 8) row.push(null);
    grid.push(row.slice(0, 8));
  }
  return grid;
}

function squareName(row: number, col: number): string {
  const files = 'abcdefgh';
  return `${files[col]}${8 - row}`;
}

export const InteractiveChessboard: React.FC<InteractiveChessboardProps> = ({
  initialFen = START_FEN,
  onMovePlayed,
}) => {
  const [board, setBoard] = useState<(string | null)[][]>(() => parseFenBoard(initialFen));
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [moves, setMoves] = useState<string[]>([]);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalInfo, setEvalInfo] = useState<string | null>(null);

  useEffect(() => {
    setBoard(parseFenBoard(initialFen));
    setSelected(null);
    setMoves([]);
    setEvalInfo(null);
  }, [initialFen]);

  const handleSquareClick = (r: number, c: number) => {
    if (!selected) {
      if (board[r][c]) {
        setSelected({ r, c });
      }
      return;
    }
    if (selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }
    const piece = board[selected.r][selected.c];
    if (!piece) {
      setSelected(null);
      return;
    }
    const next = board.map((row) => [...row]);
    next[r][c] = piece;
    next[selected.r][selected.c] = null;
    const uci = `${squareName(selected.r, selected.c)}${squareName(r, c)}`;
    setBoard(next);
    setSelected(null);
    setMoves((prev) => [...prev, uci]);
    onMovePlayed?.(uci);
  };

  const resetBoard = () => {
    setBoard(parseFenBoard(initialFen));
    setSelected(null);
    setMoves([]);
  };

  const rowOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="space-y-3">
      <div className="mx-auto grid w-full max-w-[340px] grid-cols-8 overflow-hidden rounded-xl border-2 border-white/25 shadow-2xl">
        {rowOrder.map((r) =>
          colOrder.map((c) => {
            const isLight = (r + c) % 2 === 0;
            const isSel = selected?.r === r && selected?.c === c;
            const piece = board[r][c];
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleSquareClick(r, c)}
                className={`flex aspect-square items-center justify-center text-2xl sm:text-3xl select-none transition-colors ${
                  isSel
                    ? 'bg-amber-400/80 text-black'
                    : isLight
                      ? 'bg-zinc-200 text-zinc-950 hover:bg-zinc-300'
                      : 'bg-zinc-700 text-white hover:bg-zinc-600'
                }`}
                title={squareName(r, c)}
              >
                {piece ? PIECE_UNICODE[piece] ?? '' : ''}
              </button>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20"
        >
          <RefreshCw className="h-3 w-3" /> Flip Board
        </button>
        <button
          type="button"
          onClick={resetBoard}
          className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
        <button
          type="button"
          disabled={evalLoading}
          onClick={async () => {
            setEvalLoading(true);
            try {
              const res = await ckcService.getLichessCloudEval(initialFen);
              if (!res.available || !res.pvs?.[0]) {
                setEvalInfo(res.message || 'No Lichess cloud eval cached for this FEN.');
              } else {
                const top = res.pvs[0];
                const score =
                  top.mate !== undefined
                    ? `Mate in ${top.mate}`
                    : `${((top.cp ?? 0) / 100).toFixed(2)}`;
                setEvalInfo(
                  `Lichess Eval (Depth ${res.depth ?? '?'}): ${score} • Best: ${top.moves.split(' ').slice(0, 4).join(' ')}`
                );
              }
            } catch {
              setEvalInfo('Could not reach Lichess Cloud Eval.');
            } finally {
              setEvalLoading(false);
            }
          }}
          className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20 disabled:opacity-50"
        >
          <Cpu className="h-3 w-3" /> {evalLoading ? 'Evaluating...' : 'Lichess Cloud Eval'}
        </button>
        {moves.length > 0 && (
          <span className="font-mono-id text-[11px] text-zinc-300">
            Last move: <strong className="text-white">{moves[moves.length - 1]}</strong>
          </span>
        )}
      </div>
      {evalInfo && (
        <p className="text-center font-mono-id text-[11px] text-emerald-300">{evalInfo}</p>
      )}
    </div>
  );
};
