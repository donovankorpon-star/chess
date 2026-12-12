/*
 * GAMBIT analysis engine
 * Material + piece-square evaluation, alpha-beta search with quiescence,
 * chess.com-style move classification and accuracy scoring.
 */
(function (root, factory) {
  const api = factory(root.ChessEngine);
  root.ChessAI = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';

  const MATE = 100000;

  const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const val = (p) => VALUES[(p || 'k').toLowerCase()] || 0;

  /* ------------------------------------------------------- evaluation */

  const T = {
    p: [
      0, 0, 0, 0, 0, 0, 0, 0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
      5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0,
      5, -5, -10, 0, 0, -10, -5, 5,
      5, 10, 10, -20, -20, 10, 10, 5,
      0, 0, 0, 0, 0, 0, 0, 0,
    ],
    n: [
      -50, -40, -30, -30, -30, -30, -40, -50,
      -40, -20, 0, 0, 0, 0, -20, -40,
      -30, 0, 10, 15, 15, 10, 0, -30,
      -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30,
      -30, 5, 10, 15, 15, 10, 5, -30,
      -40, -20, 0, 5, 5, 0, -20, -40,
      -50, -40, -30, -30, -30, -30, -40, -50,
    ],
    b: [
      -20, -10, -10, -10, -10, -10, -10, -20,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -10, 0, 5, 10, 10, 5, 0, -10,
      -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10,
      -10, 10, 10, 10, 10, 10, 10, -10,
      -10, 5, 0, 0, 0, 0, 5, -10,
      -20, -10, -10, -10, -10, -10, -10, -20,
    ],
    r: [
      0, 0, 0, 0, 0, 0, 0, 0,
      5, 10, 10, 10, 10, 10, 10, 5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      0, 0, 0, 5, 5, 0, 0, 0,
    ],
    q: [
      -20, -10, -10, -5, -5, -10, -10, -20,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -10, 0, 5, 5, 5, 5, 0, -10,
      -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5,
      -10, 5, 5, 5, 5, 5, 0, -10,
      -10, 0, 5, 0, 0, 0, 0, -10,
      -20, -10, -10, -5, -5, -10, -10, -20,
    ],
    k: [
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20,
      -10, -20, -20, -20, -20, -20, -20, -10,
      20, 20, 0, 0, 0, 0, 20, 20,
      20, 30, 10, 0, 0, 10, 30, 20,
    ],
    kEnd: [
      -50, -40, -30, -20, -20, -30, -40, -50,
      -30, -20, -10, 0, 0, -10, -20, -30,
      -30, -10, 20, 30, 30, 20, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30,
      -30, -10, 20, 30, 30, 20, -10, -30,
      -30, -30, 0, 0, 0, 0, -30, -30,
      -50, -30, -30, -30, -30, -30, -30, -50,
    ],
  };

  // Convert published a8-first tables to rank-1-first indexing.
  function flipTable(rows) {
    const out = [];
    for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) out.push(rows[r * 8 + f]);
    return out;
  }
  const PST = {};
  for (const key of Object.keys(T)) PST[key] = flipTable(T[key]);

  function pst(table, sq, color) {
    const rank = sq >> 4;
    const file = sq & 7;
    const idx = color === 'w' ? rank * 8 + file : (7 - rank) * 8 + file;
    return table[idx];
  }

  function evaluateWhite(state) {
    const b = state.board;
    let score = 0;
    let bishopsW = 0;
    let bishopsB = 0;
    let nonPawn = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (!E.valid(sq)) continue;
      const p = b[sq];
      if (!p) continue;
      const color = p === p.toUpperCase() ? 'w' : 'b';
      const t = p.toLowerCase();
      if (t !== 'k' && t !== 'p') nonPawn += VALUES[t];
      if (t === 'b') color === 'w' ? bishopsW++ : bishopsB++;
    }
    const endgame = nonPawn <= 1600;
    for (let sq = 0; sq < 128; sq++) {
      if (!E.valid(sq)) continue;
      const p = b[sq];
      if (!p) continue;
      const color = p === p.toUpperCase() ? 'w' : 'b';
      const t = p.toLowerCase();
      const table = t === 'k' ? (endgame ? PST.kEnd : PST.k) : PST[t];
      const v = VALUES[t] + pst(table, sq, color);
      score += color === 'w' ? v : -v;
    }
    if (bishopsW >= 2) score += 25;
    if (bishopsB >= 2) score -= 25;
    return score;
  }

  function evaluateForTurn(state) {
    const s = evaluateWhite(state);
    return state.turn === 'w' ? s : -s;
  }

  /* ------------------------------------------------------------ search */

  let nodes = 0;

  function orderMoves(moves) {
    for (const m of moves) {
      let s = 0;
      if (m.captured) s += 1000 + val(m.captured) * 10 - val(m.piece);
      if (m.promotion) s += 800 + val(m.promotion);
      if (m.castle) s += 60;
      m._order = s;
    }
    moves.sort((a, b) => b._order - a._order);
  }

  function quiesce(state, alpha, beta, ply) {
    nodes++;
    const inCheck = E.isInCheck(state, state.turn);
    if (!inCheck) {
      const stand = evaluateForTurn(state);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
    }
    let moves = E.generateLegalMoves(state);
    if (inCheck) {
      if (!moves.length) return -MATE + ply;
    } else {
      moves = moves.filter((m) => m.captured || m.promotion);
      if (!moves.length) return alpha;
    }
    orderMoves(moves);
    for (const m of moves) {
      const u = E.makeMove(state, m);
      const score = -quiesce(state, -beta, -alpha, ply + 1);
      E.unmakeMove(state, m, u);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(state, depth, alpha, beta, ply) {
    nodes++;
    if (depth <= 0) return quiesce(state, alpha, beta, ply);
    const moves = E.generateLegalMoves(state);
    if (!moves.length) return E.isInCheck(state, state.turn) ? -MATE + ply : 0;
    orderMoves(moves);
    for (const m of moves) {
      const u = E.makeMove(state, m);
      const score = -negamax(state, depth - 1, -beta, -alpha, ply + 1);
      E.unmakeMove(state, m, u);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function analyze(state, depth) {
    nodes = 0;
    const moves = E.generateLegalMoves(state);
    if (!moves.length) {
      return { best: null, second: null, results: [], nodes, mate: E.isInCheck(state, state.turn) ? -MATE : 0 };
    }
    orderMoves(moves);
    const results = [];
    let alpha = -Infinity;
    for (const m of moves) {
      const u = E.makeMove(state, m);
      const score = -negamax(state, depth - 1, -Infinity, -alpha, 1);
      E.unmakeMove(state, m, u);
      results.push({ move: m, score });
      if (score > alpha) alpha = score;
    }
    results.sort((a, b) => b.score - a.score);
    return { best: results[0], second: results[1] || null, results, nodes, depth };
  }

  function scoreMove(state, move, depth) {
    nodes = 0;
    const u = E.makeMove(state, move);
    const score = -negamax(state, depth - 1, -Infinity, Infinity, 1);
    E.unmakeMove(state, move, u);
    return { score, nodes };
  }

  const LEVEL_DEPTH = { easy: 1, medium: 2, hard: 3, master: 4 };

  function chooseMove(state, level) {
    const depth = LEVEL_DEPTH[level] || 2;
    const analysis = analyze(state, depth);
    if (!analysis.best) return null;
    if (level === 'easy') {
      const pool = analysis.results.filter((r) => r.score >= analysis.best.score - 130).slice(0, 5);
      return pool[Math.floor(Math.random() * pool.length)].move;
    }
    if (level === 'medium' && Math.random() < 0.22) {
      const pool = analysis.results.filter((r) => r.score >= analysis.best.score - 60).slice(0, 3);
      return pool[Math.floor(Math.random() * pool.length)].move;
    }
    return analysis.best.move;
  }

  /* ------------------------------------------------------- win / accuracy */

  function winPercent(cp) {
    if (cp >= MATE - 2000) return 100;
    if (cp <= -MATE + 2000) return 0;
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }

  function accuracyFromWinLoss(winLoss) {
    const acc = 103.1668 * Math.exp(-0.04354 * Math.max(0, winLoss)) - 3.1669;
    return Math.max(0, Math.min(100, acc));
  }

  /* ------------------------------------------------------ classification */

  const CLASSIFICATIONS = {
    brilliant: { key: 'brilliant', label: 'Brilliant', icon: '!!', color: '#1fb8a6' },
    great: { key: 'great', label: 'Great move', icon: '!', color: '#5b8baf' },
    best: { key: 'best', label: 'Best move', icon: '★', color: '#81b64c' },
    excellent: { key: 'excellent', label: 'Excellent', icon: '✓', color: '#96bc4b' },
    good: { key: 'good', label: 'Good', icon: '●', color: '#96af8b' },
    book: { key: 'book', label: 'Book move', icon: '❖', color: '#a88865' },
    forced: { key: 'forced', label: 'Forced', icon: '→', color: '#8a8f98' },
    inaccuracy: { key: 'inaccuracy', label: 'Inaccuracy', icon: '?!', color: '#f7c631' },
    mistake: { key: 'mistake', label: 'Mistake', icon: '?', color: '#ffa459' },
    miss: { key: 'miss', label: 'Missed win', icon: '×', color: '#ff7769' },
    blunder: { key: 'blunder', label: 'Blunder', icon: '??', color: '#fa412d' },
  };

  const BOOK_LINES = [
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
    ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4'],
    ['e4', 'e5', 'Nf3', 'Nf6'],
    ['e4', 'e5', 'Nc3', 'Nf6'],
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'],
    ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4'],
    ['e4', 'c5', 'Nc3', 'Nc6'],
    ['e4', 'e6', 'd4', 'd5'],
    ['e4', 'c6', 'd4', 'd5'],
    ['e4', 'd5', 'exd5', 'Qxd5'],
    ['d4', 'd5', 'c4', 'e6'],
    ['d4', 'd5', 'c4', 'c6'],
    ['d4', 'd5', 'c4', 'dxc4'],
    ['d4', 'd5', 'Nf3', 'Nf6'],
    ['d4', 'Nf6', 'c4', 'g6'],
    ['d4', 'Nf6', 'c4', 'e6'],
    ['d4', 'Nf6', 'c4', 'd6'],
    ['c4', 'e5', 'Nc3', 'Nf6'],
    ['c4', 'c5', 'Nf3', 'Nf6'],
    ['Nf3', 'd5', 'd4', 'Nf6'],
  ];

  function isBook(sanHistory) {
    if (!sanHistory.length) return false;
    return BOOK_LINES.some(
      (line) => sanHistory.length <= line.length && sanHistory.every((s, i) => line[i] === s)
    );
  }

  function isSacrifice(before, after, move) {
    if (!move.captured && move.promotion === null && move.piece.toLowerCase() === 'p') return false;
    const gained = move.captured ? val(move.captured) : 0;
    const movedVal = move.promotion ? val(move.promotion) : val(move.piece);
    const replies = E.generateLegalMoves(after);
    let worst = 0;
    for (const r of replies) {
      if (r.to !== move.to || !r.captured) continue;
      const net = gained - movedVal;
      worst = Math.min(worst, net);
    }
    return worst <= -150;
  }

  function sameMove(a, b) {
    return a && b && a.from === b.from && a.to === b.to && (a.promotion || null) === (b.promotion || null);
  }

  function classify(opts) {
    const { before, after, move, san, analysisBefore, playedScore, book, ply } = opts;
    const best = analysisBefore.best;
    const second = analysisBefore.second;
    const bestEval = best ? best.score : 0;
    const secondEval = second ? second.score : -Infinity;
    const playedEval = playedScore;
    const winBefore = winPercent(bestEval);
    const winAfter = winPercent(playedEval);
    const winLoss = Math.max(0, winBefore - winAfter);
    const isBest = sameMove(move, best && best.move);
    const movesAvailable = analysisBefore.results.length;

    let key = 'good';

    if (book) key = 'book';
    else if (movesAvailable === 1) key = 'forced';
    else {
      const sacrifice = isSacrifice(before, after, move);
      const nearBest = isBest || playedEval >= bestEval - 25;

      if (
        sacrifice &&
        nearBest &&
        winAfter >= 50 &&
        winLoss <= 6 &&
        ply >= 10
      ) {
        key = 'brilliant';
      } else if (
        isBest &&
        second &&
        bestEval - secondEval >= 200 &&
        winAfter >= 55 &&
        movesAvailable > 1
      ) {
        key = 'great';
      } else if (winLoss >= 20 && winBefore >= 80 && winAfter <= 55 && !isBest) {
        key = 'miss';
      } else if (winLoss >= 20) {
        key = 'blunder';
      } else if (winLoss >= 10) {
        key = 'mistake';
      } else if (winLoss >= 5) {
        key = 'inaccuracy';
      } else if (isBest) {
        key = 'best';
      } else if (winLoss >= 2) {
        key = 'excellent';
      } else {
        key = 'good';
      }
    }

    const meta = CLASSIFICATIONS[key];
    const moverColor = before.turn;
    return Object.assign({}, meta, {
      key,
      winBefore,
      winAfter,
      winLoss,
      evalBefore: bestEval,
      evalAfter: playedEval,
      evalWhite: moverColor === 'w' ? playedEval : -playedEval,
      accuracy: key === 'book' || key === 'forced' ? null : accuracyFromWinLoss(winLoss),
      sacrifice: isSacrifice(before, after, move),
      isBest,
      san,
      bestSan: best ? E.moveToSan(before, best.move) : null,
      moverColor,
    });
  }

  function accuracySummary(moves) {
    const byColor = { w: [], b: [] };
    for (const m of moves) {
      if (m.classification && m.classification.accuracy != null) {
        byColor[m.color].push(m.classification.accuracy);
      }
    }
    const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    return { w: avg(byColor.w), b: avg(byColor.b) };
  }

  const PIECE_LABEL = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

  function reviewNote(rec) {
    const c = rec.classification;
    const san = rec.san || '';
    if (!c) {
      return { label: 'Analyzing', icon: '·', color: '#8a8f98', title: 'Analyzing', text: 'The engine is still looking at this move.' };
    }
    const score = (cp) => {
      if (cp == null) return '?';
      if (Math.abs(cp) > 90000) return cp > 0 ? 'a forced mate' : 'being mated';
      return (cp > 0 ? '+' : '') + (cp / 100).toFixed(1);
    };
    const facts = [];
    if (san.includes('#')) facts.push('It delivers checkmate.');
    else if (san.includes('+')) facts.push('It gives check.');
    if (rec.move && rec.move.castle) facts.push('The king castles to safety.');
    if (rec.move && rec.move.promotion) facts.push('The pawn promotes.');
    if (rec.move && rec.move.captured) facts.push('It takes the ' + (PIECE_LABEL[rec.move.captured.toLowerCase()] || 'piece') + '.');

    let why = '';
    switch (c.key) {
      case 'brilliant': why = 'A sound sacrifice - the position is still winning after the dust settles.'; break;
      case 'great': why = 'This was the only move that kept the advantage.'; break;
      case 'best': why = "The engine's top choice."; break;
      case 'excellent': why = 'Nearly the best move; nothing changes.'; break;
      case 'good': why = 'A solid move, though there was something stronger.'; break;
      case 'book': why = 'A known opening move.'; break;
      case 'forced': why = 'The only legal move.'; break;
      case 'inaccuracy': why = 'Slightly imprecise - a small slice of your winning chances slips away.'; break;
      case 'mistake': why = 'This is a mistake and gives away a big part of your advantage.'; break;
      case 'miss': why = 'A winning continuation was available and this lets it go.'; break;
      case 'blunder': why = 'This is a blunder and changes the result of the game.'; break;
      default: why = '';
    }
    let better = '';
    if (['good', 'inaccuracy', 'mistake', 'miss', 'blunder'].indexOf(c.key) >= 0 && c.bestSan && c.bestSan !== san) {
      better = ` ${c.bestSan} was better (${score(c.evalBefore)} instead of ${score(c.evalAfter)}).`;
    }
    return {
      label: c.label,
      icon: c.icon,
      color: c.color,
      title: c.label,
      text: facts.concat(why ? [why] : []).join(' ') + better,
      accuracy: c.accuracy,
      winLoss: Math.round(c.winLoss),
    };
  }

  return {
    MATE, VALUES, evaluateWhite, evaluateForTurn,
    reviewNote,
    analyze, scoreMove, chooseMove,
    winPercent, accuracyFromWinLoss, classify, isBook, isSacrifice, sameMove,
    CLASSIFICATIONS, BOOK_LINES, accuracySummary,
    LEVEL_DEPTH,
  };
});
