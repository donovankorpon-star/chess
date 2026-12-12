/*
 * GAMBIT chess engine
 * 0x88 board representation, full legal move generation, SAN, FEN, perft.
 * Runs in the browser (window.ChessEngine) and in CommonJS for tests.
 */
(function (root, factory) {
  const api = factory();
  root.ChessEngine = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FILES = 'abcdefgh';
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const KNIGHT_OFFSETS = [-33, -31, -18, -14, 14, 18, 31, 33];
  const BISHOP_OFFSETS = [-17, -15, 15, 17];
  const ROOK_OFFSETS = [-16, -1, 1, 16];
  const KING_OFFSETS = [-17, -16, -15, -1, 1, 15, 16, 17];

  const valid = (sq) => sq >= 0 && sq < 128 && !(sq & 0x88);
  const colorOf = (p) => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const sqToAlg = (sq) => FILES[sq & 7] + ((sq >> 4) + 1);
  const algToSq = (a) => (parseInt(a[1], 10) - 1) * 16 + FILES.indexOf(a[0]);
  // UI index: a8 = 0 ... h1 = 63 (row-major from the top, white's view)
  const sqToUI = (sq) => (7 - (sq >> 4)) * 8 + (sq & 7);
  const uiToSq = (ui) => (7 - Math.floor(ui / 8)) * 16 + (ui % 8);

  const PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

  /* ------------------------------------------------------------------ FEN */

  function fromFEN(fen) {
    const parts = (fen || START_FEN).trim().split(/\s+/);
    const board = new Array(128).fill(null);
    let rank = 7;
    let file = 0;
    for (const ch of parts[0]) {
      if (ch === '/') { rank--; file = 0; }
      else if (ch >= '1' && ch <= '8') file += +ch;
      else { if (rank >= 0 && file < 8) board[rank * 16 + file] = ch; file++; }
    }
    let castling = 0;
    if (parts[2] && parts[2] !== '-') {
      if (parts[2].includes('K')) castling |= 1;
      if (parts[2].includes('Q')) castling |= 2;
      if (parts[2].includes('k')) castling |= 4;
      if (parts[2].includes('q')) castling |= 8;
    }
    const kings = { w: -1, b: -1 };
    for (let sq = 0; sq < 128; sq++) {
      if (!valid(sq)) continue;
      if (board[sq] === 'K') kings.w = sq;
      else if (board[sq] === 'k') kings.b = sq;
    }
    return {
      board,
      turn: parts[1] === 'b' ? 'b' : 'w',
      castling,
      ep: parts[3] && parts[3] !== '-' ? algToSq(parts[3]) : -1,
      halfmove: +(parts[4] || 0) || 0,
      fullmove: +(parts[5] || 1) || 1,
      kings,
      history: [],
    };
  }

  function toFEN(state) {
    let rows = [];
    for (let rank = 7; rank >= 0; rank--) {
      let row = '';
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const p = state.board[rank * 16 + file];
        if (!p) empty++;
        else { if (empty) { row += empty; empty = 0; } row += p; }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    let cast = '';
    if (state.castling & 1) cast += 'K';
    if (state.castling & 2) cast += 'Q';
    if (state.castling & 4) cast += 'k';
    if (state.castling & 8) cast += 'q';
    return [
      rows.join('/'),
      state.turn,
      cast || '-',
      state.ep >= 0 ? sqToAlg(state.ep) : '-',
      state.halfmove,
      state.fullmove,
    ].join(' ');
  }

  function clone(state) {
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: state.castling,
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      kings: { w: state.kings.w, b: state.kings.b },
      history: [],
    };
  }

  function positionKey(state) {
    let s = '';
    for (let sq = 0; sq < 128; sq++) {
      if (!valid(sq)) continue;
      s += state.board[sq] || '.';
    }
    return s + '|' + state.turn + '|' + state.castling + '|' + (state.ep >= 0 ? state.ep : '-');
  }

  /* --------------------------------------------------------------- attacks */

  function isAttacked(board, sq, byColor) {
    // pawns
    if (byColor === 'w') {
      for (const off of [-17, -15]) {
        const s = sq + off;
        if (valid(s) && board[s] === 'P') return true;
      }
    } else {
      for (const off of [15, 17]) {
        const s = sq + off;
        if (valid(s) && board[s] === 'p') return true;
      }
    }
    // knights
    for (const off of KNIGHT_OFFSETS) {
      const s = sq + off;
      if (valid(s)) {
        const p = board[s];
        if (p && colorOf(p) === byColor && p.toLowerCase() === 'n') return true;
      }
    }
    // king
    for (const off of KING_OFFSETS) {
      const s = sq + off;
      if (valid(s)) {
        const p = board[s];
        if (p && colorOf(p) === byColor && p.toLowerCase() === 'k') return true;
      }
    }
    // sliders
    for (const off of BISHOP_OFFSETS) {
      let s = sq + off;
      while (valid(s)) {
        const p = board[s];
        if (p) {
          if (colorOf(p) === byColor) {
            const t = p.toLowerCase();
            if (t === 'b' || t === 'q') return true;
          }
          break;
        }
        s += off;
      }
    }
    for (const off of ROOK_OFFSETS) {
      let s = sq + off;
      while (valid(s)) {
        const p = board[s];
        if (p) {
          if (colorOf(p) === byColor) {
            const t = p.toLowerCase();
            if (t === 'r' || t === 'q') return true;
          }
          break;
        }
        s += off;
      }
    }
    return false;
  }

  function isInCheck(state, color) {
    const k = state.kings[color];
    return k >= 0 && isAttacked(state.board, k, other(color));
  }

  /* ----------------------------------------------------------- move making */

  const CORNER_RIGHTS = { 0: 2, 7: 1, 112: 8, 119: 4 };

  function makeMove(state, move) {
    const b = state.board;
    const undo = {
      castling: state.castling,
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      captured: null,
      capturedSq: -1,
      kingsW: state.kings.w,
      kingsB: state.kings.b,
    };
    const mover = state.turn;
    const piece = b[move.from];

    const capSq = move.capturedSq != null ? move.capturedSq : move.to;
    if (b[capSq] && capSq !== move.from) {
      undo.captured = b[capSq];
      undo.capturedSq = capSq;
      b[capSq] = null;
    }

    b[move.from] = null;
    b[move.to] = move.promotion
      ? (mover === 'w' ? move.promotion.toUpperCase() : move.promotion.toLowerCase())
      : piece;
    if (piece.toLowerCase() === 'k') state.kings[mover] = move.to;

    if (move.castle) {
      const rf = move.rookFrom;
      const rt = move.rookTo;
      b[rt] = b[rf];
      b[rf] = null;
    }

    // castling rights
    let cast = state.castling;
    if (piece.toLowerCase() === 'k') cast &= mover === 'w' ? ~3 : ~12;
    if (move.from in CORNER_RIGHTS) cast &= ~CORNER_RIGHTS[move.from];
    if (capSq in CORNER_RIGHTS) cast &= ~CORNER_RIGHTS[capSq];
    state.castling = cast;

    // en passant target
    state.ep = move.double ? (move.from + move.to) >> 1 : -1;

    state.halfmove = (undo.captured || piece.toLowerCase() === 'p') ? 0 : state.halfmove + 1;
    state.turn = other(mover);
    if (state.turn === 'w') state.fullmove++;
    return undo;
  }

  function unmakeMove(state, move, undo) {
    const b = state.board;
    b[move.from] = move.piece;
    b[move.to] = null;
    if (undo.captured && undo.capturedSq >= 0) b[undo.capturedSq] = undo.captured;
    if (move.castle) {
      b[move.rookFrom] = b[move.rookTo];
      b[move.rookTo] = null;
    }
    state.castling = undo.castling;
    state.ep = undo.ep;
    state.halfmove = undo.halfmove;
    state.fullmove = undo.fullmove;
    state.kings.w = undo.kingsW;
    state.kings.b = undo.kingsB;
    state.turn = other(state.turn);
  }

  /* ------------------------------------------------------------ generation */

  function mkMove(from, to, piece, extra) {
    return Object.assign({
      from, to, piece,
      captured: null,
      capturedSq: -1,
      promotion: null,
      castle: null,
      double: false,
      ep: false,
      san: null,
    }, extra || {});
  }

  function pushPawnMove(list, from, to, piece, captured, color, extra) {
    const lastRank = color === 'w' ? 7 : 0;
    if ((to >> 4) === lastRank) {
      for (const promo of ['q', 'r', 'b', 'n']) {
        list.push(mkMove(from, to, piece, Object.assign({ promotion: promo, captured: captured || null }, extra || {})));
      }
    } else {
      list.push(mkMove(from, to, piece, Object.assign({ captured: captured || null }, extra || {})));
    }
  }

  function generatePseudoMoves(state, color) {
    const b = state.board;
    const moves = [];
    for (let sq = 0; sq < 128; sq++) {
      if (!valid(sq)) continue;
      const piece = b[sq];
      if (!piece || colorOf(piece) !== color) continue;
      const t = piece.toLowerCase();

      if (t === 'p') {
        const dir = color === 'w' ? 16 : -16;
        const startRank = color === 'w' ? 1 : 6;
        const one = sq + dir;
        if (valid(one) && !b[one]) {
          pushPawnMove(moves, sq, one, piece, null, color);
          const two = sq + dir * 2;
          if ((sq >> 4) === startRank && valid(two) && !b[two]) {
            moves.push(mkMove(sq, two, piece, { double: true }));
          }
        }
        for (const dc of [dir - 1, dir + 1]) {
          const to = sq + dc;
          if (!valid(to)) continue;
          // file wrap sanity: dc = +-1 around dir, 0x88 validity handles it, but double check column delta
          if (Math.abs((to & 7) - (sq & 7)) !== 1) continue;
          if (b[to] && colorOf(b[to]) !== color) {
            pushPawnMove(moves, sq, to, piece, b[to], color, { capturedSq: to });
          } else if (to === state.ep && !b[to]) {
            const capSq = to - dir;
            const capPiece = b[capSq];
            if (capPiece && colorOf(capPiece) !== color && capPiece.toLowerCase() === 'p') {
              moves.push(mkMove(sq, to, piece, { captured: capPiece, capturedSq: capSq, ep: true }));
            }
          }
        }
      } else if (t === 'n' || t === 'k') {
        const offsets = t === 'n' ? KNIGHT_OFFSETS : KING_OFFSETS;
        for (const off of offsets) {
          const to = sq + off;
          if (!valid(to)) continue;
          if (!b[to]) moves.push(mkMove(sq, to, piece));
          else if (colorOf(b[to]) !== color) moves.push(mkMove(sq, to, piece, { captured: b[to], capturedSq: to }));
        }
        if (t === 'k') {
          const home = color === 'w' ? 4 : 116;
          if (sq === home) {
            const kRight = color === 'w' ? 1 : 4;
            const qRight = color === 'w' ? 2 : 8;
            const rookK = color === 'w' ? 7 : 119;
            const rookQ = color === 'w' ? 0 : 112;
            if ((state.castling & kRight) && !b[home + 1] && !b[home + 2] && b[rookK] && b[rookK].toLowerCase() === 'r' && colorOf(b[rookK]) === color) {
              moves.push(mkMove(sq, home + 2, piece, { castle: 'k', rookFrom: rookK, rookTo: home + 1 }));
            }
            if ((state.castling & qRight) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[rookQ] && b[rookQ].toLowerCase() === 'r' && colorOf(b[rookQ]) === color) {
              moves.push(mkMove(sq, home - 2, piece, { castle: 'q', rookFrom: rookQ, rookTo: home - 1 }));
            }
          }
        }
      } else {
        const offsets = t === 'b' ? BISHOP_OFFSETS : t === 'r' ? ROOK_OFFSETS : BISHOP_OFFSETS.concat(ROOK_OFFSETS);
        for (const off of offsets) {
          let to = sq + off;
          while (valid(to)) {
            if (!b[to]) moves.push(mkMove(sq, to, piece));
            else {
              if (colorOf(b[to]) !== color) moves.push(mkMove(sq, to, piece, { captured: b[to], capturedSq: to }));
              break;
            }
            to += off;
          }
        }
      }
    }
    return moves;
  }

  function generateLegalMoves(state) {
    const mover = state.turn;
    const opp = other(mover);
    const pseudo = generatePseudoMoves(state, mover);
    const legal = [];
    for (const move of pseudo) {
      if (move.castle) {
        const home = mover === 'w' ? 4 : 116;
        const path = move.castle === 'k' ? [home, home + 1, home + 2] : [home, home - 1, home - 2];
        let safe = true;
        for (const s of path) {
          if (isAttacked(state.board, s, opp)) { safe = false; break; }
        }
        if (!safe) continue;
      }
      const undo = makeMove(state, move);
      const kingSq = state.kings[mover];
      const ok = !isAttacked(state.board, kingSq, opp);
      unmakeMove(state, move, undo);
      if (ok) legal.push(move);
    }
    return legal;
  }

  /* ------------------------------------------------------------------- SAN */

  function moveToSan(state, move) {
    let san;
    if (move.castle) {
      san = move.castle === 'k' ? 'O-O' : 'O-O-O';
    } else if (move.piece.toLowerCase() === 'p') {
      san = (move.captured ? FILES[move.from & 7] + 'x' : '') + sqToAlg(move.to);
      if (move.promotion) san += '=' + move.promotion.toUpperCase();
    } else {
      const letter = move.piece.toUpperCase();
      const others = generateLegalMoves(state).filter(
        (m) => m.to === move.to && m.piece === move.piece && m.from !== move.from
      );
      let dis = '';
      if (others.length) {
        const sameFile = others.some((m) => (m.from & 7) === (move.from & 7));
        const sameRank = others.some((m) => (m.from >> 4) === (move.from >> 4));
        if (!sameFile) dis = FILES[move.from & 7];
        else if (!sameRank) dis = String((move.from >> 4) + 1);
        else dis = sqToAlg(move.from);
      }
      san = letter + dis + (move.captured ? 'x' : '') + sqToAlg(move.to);
    }
    const undo = makeMove(state, move);
    const oppMoves = generateLegalMoves(state);
    if (isInCheck(state, state.turn)) san += oppMoves.length ? '+' : '#';
    unmakeMove(state, move, undo);
    return san;
  }

  /* ---------------------------------------------------------------- status */

  function isInsufficientMaterial(board) {
    const pieces = [];
    for (let sq = 0; sq < 128; sq++) {
      if (!valid(sq)) continue;
      const p = board[sq];
      if (!p || p.toLowerCase() === 'k') continue;
      pieces.push({ p: p.toLowerCase(), sq });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && (pieces[0].p === 'b' || pieces[0].p === 'n')) return true;
    if (pieces.length === 2 && pieces.every((x) => x.p === 'b')) {
      const colors = pieces.map((x) => ((x.sq >> 4) + (x.sq & 7)) & 1);
      if (colors[0] === colors[1]) return true;
    }
    return false;
  }

  function getStatus(state, repetitionCount) {
    const moves = generateLegalMoves(state);
    const check = isInCheck(state, state.turn);
    if (!moves.length) {
      if (check) {
        return { over: true, result: state.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate', check: true, winner: other(state.turn) };
      }
      return { over: true, result: '1/2-1/2', reason: 'stalemate', check: false, winner: null };
    }
    if (state.halfmove >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty-move rule', check, winner: null };
    if (isInsufficientMaterial(state.board)) return { over: true, result: '1/2-1/2', reason: 'insufficient material', check, winner: null };
    if (repetitionCount >= 3) return { over: true, result: '1/2-1/2', reason: 'threefold repetition', check, winner: null };
    return { over: false, check, winner: null };
  }

  function findMove(state, from, to, promotion) {
    const moves = generateLegalMoves(state);
    return moves.find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === (promotion || 'q'))) || null;
  }

  /* ----------------------------------------------------------------- perft */

  function perft(state, depth) {
    if (depth === 0) return 1;
    const moves = generateLegalMoves(state);
    if (depth === 1) return moves.length;
    let nodes = 0;
    for (const m of moves) {
      const u = makeMove(state, m);
      nodes += perft(state, depth - 1);
      unmakeMove(state, m, u);
    }
    return nodes;
  }

  /* -------------------------------------------------------------- material */

  function materialCount(board, color) {
    let total = 0;
    const counts = { p: 0, n: 0, b: 0, r: 0, q: 0 };
    for (let sq = 0; sq < 128; sq++) {
      if (!valid(sq)) continue;
      const p = board[sq];
      if (!p || colorOf(p) !== color) continue;
      const t = p.toLowerCase();
      if (t === 'k') continue;
      counts[t]++;
      total += PIECE_VALUE[t];
    }
    return { total, counts };
  }

  return {
    START_FEN, FILES, PIECE_VALUE,
    fromFEN, toFEN, clone, positionKey,
    isAttacked, isInCheck,
    makeMove, unmakeMove,
    generatePseudoMoves, generateLegalMoves,
    moveToSan, getStatus, findMove, perft, materialCount,
    sqToAlg, algToSq, sqToUI, uiToSq, valid,
  };
});
