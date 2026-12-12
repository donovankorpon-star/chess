/*
 * GAMBIT controller
 */
(function () {
  'use strict';

  const E = window.ChessEngine;
  const AI = window.ChessAI;
  const Pieces = window.Pieces;
  const Sound = window.Sound;
  const FX = window.FX;

  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const colorName = (c) => (c === 'w' ? 'White' : 'Black');
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const ANALYSIS_DEPTH = 3;
  const START = E.START_FEN;
  const INITIAL_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };

  const game = {
    state: E.fromFEN(START),
    mode: 'ai',
    level: 'medium',
    orientation: 'w',
    playerColor: 'w',
    selected: -1,
    legal: [],
    history: [],
    positions: {},
    over: false,
    status: null,
    thinking: false,
    cinematic: false,
    cinematicPending: false,
    mateCinematicPlayed: false,
    soundOn: true,
    hint: null,
    pendingPromotion: null,
    started: false,
    reviewIndex: null,
    puzzleMode: false,
    puzzle: null,
    puzzleSaved: null,
    puzzleStats: null,
    puzzleDifficulty: 'easy',
  };

  const analysisQueue = [];
  let analysisRunning = false;
  let cinematicTimer = null;

  let boardEl;
  let piecesLayer;
  let fxCanvas;
  let moveListEl;
  let statusEl;
  let evalFill;
  let soundBtn;

  /* ------------------------------------------------------------- helpers */

  function startPositions() {
    game.positions = {};
    game.positions[E.positionKey(game.state)] = 1;
  }

  function displayRC(sq) {
    const rank = sq >> 4;
    const file = sq & 7;
    if (game.orientation === 'w') return { row: 7 - rank, col: file };
    return { row: rank, col: 7 - file };
  }

  function squareEl(sq) {
    return boardEl.querySelector(`.square[data-sq="${sq}"]`);
  }

  function colorOf(p) {
    return p === p.toUpperCase() ? 'w' : 'b';
  }

  function reviewing() {
    return game.reviewIndex != null && !!game.history[game.reviewIndex];
  }

  function viewState() {
    return reviewing() ? E.fromFEN(game.history[game.reviewIndex].fenAfter) : game.state;
  }

  function canInteract() {
    if (game.puzzleMode) {
      const p = game.puzzle;
      if (!p || p.solved || p.busy) return false;
      return game.state.turn === p.solverColor;
    }
    if (reviewing()) return false;
    if (game.over || game.thinking || game.cinematic || game.cinematicPending) return false;
    if (game.mode === 'ai' && game.state.turn !== game.playerColor) return false;
    return true;
  }

  /* ------------------------------------------------------------- render */

  function buildBoard() {
    boardEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = game.orientation === 'w' ? (7 - row) * 16 + col : row * 16 + (7 - col);
        const file = sq & 7;
        const rank = sq >> 4;
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'square ' + ((file + rank) % 2 === 0 ? 'light' : 'dark');
        el.dataset.sq = sq;
        el.setAttribute('aria-label', E.sqToAlg(sq));
        if (col === 0) {
          const c = document.createElement('span');
          c.className = 'coord rank';
          c.textContent = rank + 1;
          el.appendChild(c);
        }
        if (row === 7) {
          const c = document.createElement('span');
          c.className = 'coord file';
          c.textContent = E.FILES[file];
          el.appendChild(c);
        }
        frag.appendChild(el);
      }
    }
    boardEl.appendChild(frag);
  }

  function renderPieces() {
    piecesLayer.innerHTML = '';
    const frag = document.createDocumentFragment();
    const shown = viewState();
    for (let sq = 0; sq < 128; sq++) {
      if (!E.valid(sq)) continue;
      const p = shown.board[sq];
      if (!p) continue;
      const rc = displayRC(sq);
      const el = document.createElement('div');
      el.className = 'piece ' + colorOf(p);
      el.dataset.sq = sq;
      el.style.transform = `translate(${rc.col * 100}%, ${rc.row * 100}%)`;
      el.innerHTML = Pieces.svg(p.toLowerCase());
      frag.appendChild(el);
    }
    piecesLayer.appendChild(frag);
  }

  function renderSquares() {
    const last = reviewing() ? game.history[game.reviewIndex] : game.history[game.history.length - 1];
    const checkSq = !reviewing() && game.status && game.status.check ? game.state.kings[game.state.turn] : -1;
    for (const el of $$('.square', boardEl)) {
      const sq = +el.dataset.sq;
      el.classList.toggle('last', !!last && (last.move.from === sq || last.move.to === sq));
      el.classList.toggle('selected', game.selected === sq);
      el.classList.toggle('check', sq === checkSq);
      el.classList.toggle('hint-from', !!game.hint && game.hint.from === sq);
      el.classList.toggle('hint-to', !!game.hint && game.hint.to === sq);
      for (const n of el.querySelectorAll('.move-dot, .move-ring')) n.remove();
      if (game.selected >= 0) {
        const target = game.legal.find((m) => m.to === sq);
        if (target) {
          const dot = document.createElement('span');
          dot.className = target.captured ? 'move-ring' : 'move-dot';
          el.appendChild(dot);
        }
      }
    }
  }

  function capturedFor(color) {
    // pieces of `color` that have been captured
    const current = E.materialCount(viewState().board, color).counts;
    const out = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const missing = Math.max(0, (INITIAL_COUNTS[t] || 0) - (current[t] || 0));
      for (let i = 0; i < missing; i++) out.push(t);
    }
    return out;
  }

  function renderPlayerCard(side, color) {
    const isTop = side === 'top';
    const card = isTop ? $('#topPlayer') : $('#bottomPlayer');
    const nameEl = isTop ? $('#topName') : $('#bottomName');
    const subEl = isTop ? $('#topSub') : $('#bottomSub');
    const avatarEl = isTop ? $('#topAvatar') : $('#bottomAvatar');
    const capturedEl = isTop ? $('#topCaptured') : $('#bottomCaptured');
    const materialEl = isTop ? $('#topMaterial') : $('#bottomMaterial');

    let name;
    let sub;
    if (game.puzzleMode) {
      name = colorName(color);
      sub = 'Puzzle';
    } else if (game.mode === 'ai') {
      const isPlayer = color === game.playerColor;
      name = isPlayer ? 'You' : 'Gambit Engine';
      sub = isPlayer ? colorName(color) : `${cap(game.level)} · ${colorName(color)}`;
    } else {
      name = color === 'w' ? 'Player 1' : 'Player 2';
      sub = `${colorName(color)} · 2 Player`;
    }
    nameEl.textContent = name;
    subEl.textContent = sub;

    avatarEl.className = 'avatar ' + color;
    avatarEl.innerHTML = Pieces.svg(game.mode === 'ai' && color !== game.playerColor ? 'n' : 'k');

    const captured = capturedFor(other(color));
    const counts = {};
    for (const t of captured) counts[t] = (counts[t] || 0) + 1;
    capturedEl.innerHTML = ['q', 'r', 'b', 'n', 'p']
      .filter((t) => counts[t])
      .map((t) => `<span class="mini-group" title="${counts[t]}× ${t.toUpperCase()} captured">
        <span class="mini ${other(color)}">${Pieces.svg(t)}</span>
        ${counts[t] > 1 ? `<b class="mini-count">${counts[t]}</b>` : ''}
      </span>`)
      .join('');

    const shown = viewState();
    const wm = E.materialCount(shown.board, 'w').total;
    const bm = E.materialCount(shown.board, 'b').total;
    const diff = wm - bm;
    const ahead = color === 'w' ? diff : -diff;
    materialEl.textContent = ahead > 0 ? '+' + Math.round(ahead / 100) : '';

    card.classList.toggle('active', !game.over && !reviewing() && game.state.turn === color);
  }

  function renderPlayers() {
    const topColor = game.orientation === 'w' ? 'b' : 'w';
    renderPlayerCard('top', topColor);
    renderPlayerCard('bottom', other(topColor));
  }

  function classificationChip(rec) {
    if (!rec.classification) {
      return '<span class="cls-chip pending" title="Analyzing…">·</span>';
    }
    const c = rec.classification;
    return `<span class="cls-chip" style="background:${c.color}" title="${c.label}">${c.icon}</span>`;
  }

  function renderMoveList() {
    if (!game.history.length) {
      moveListEl.innerHTML = '<div class="empty-moves">Make a move to begin<span class="ellipsis">…</span></div>';
      return;
    }
    const rows = [];
    for (let i = 0; i < game.history.length; i += 2) {
      const w = game.history[i];
      const b = game.history[i + 1];
      const num = i / 2 + 1;
      const cell = (rec, idx) => {
        if (!rec) return '<div class="move-ply"></div>';
        const isLast = idx === game.history.length - 1;
        const isReview = game.reviewIndex === idx;
        return `<button class="move-ply ${isLast ? 'current' : ''} ${isReview ? 'review' : ''}" data-idx="${idx}" type="button">
          ${classificationChip(rec)}
          <span class="move-san">${rec.san}</span>
        </button>`;
      };
      rows.push(`<div class="move-row">
        <div class="move-num">${num}.</div>
        ${cell(w, i)}
        ${cell(b, i + 1)}
      </div>`);
    }
    moveListEl.innerHTML = rows.join('');
    if (reviewing()) {
      const el = moveListEl.querySelector('.move-ply.review');
      if (el) el.scrollIntoView({ block: 'nearest' });
    } else {
      moveListEl.scrollTop = moveListEl.scrollHeight;
    }
  }

  function renderAccuracy() {
    const summary = AI.accuracySummary(game.history);
    const anyW = game.history.some((h) => h.color === 'w' && h.classification && h.classification.accuracy != null);
    const anyB = game.history.some((h) => h.color === 'b' && h.classification && h.classification.accuracy != null);
    $('#accWhite').textContent = anyW ? summary.w.toFixed(1) + '%' : '–';
    $('#accBlack').textContent = anyB ? summary.b.toFixed(1) + '%' : '–';
    $('#goAccWhite').textContent = anyW ? summary.w.toFixed(1) + '%' : '–';
    $('#goAccBlack').textContent = anyB ? summary.b.toFixed(1) + '%' : '–';
  }

  function renderEvalBar() {
    let evalWhite = 0;
    const upto = reviewing() ? game.reviewIndex : game.history.length - 1;
    for (let i = upto; i >= 0; i--) {
      const c = game.history[i].classification;
      if (c) { evalWhite = c.evalWhite; break; }
    }
    const pct = Math.max(3, Math.min(97, AI.winPercent(evalWhite)));
    evalFill.style.height = pct + '%';
    const tag = $('#evalTag');
    const v = evalWhite / 100;
    tag.textContent = (v > 0 ? '+' : '') + v.toFixed(1);
  }

  function renderStatus() {
    const liveBtn = $('#reviewLiveBtn');
    if (liveBtn) liveBtn.hidden = !reviewing();
    if (reviewing()) {
      statusEl.textContent = 'Reviewing ' + game.history[game.reviewIndex].san;
    } else if (game.over && game.status) {
      const s = game.status;
      statusEl.textContent = s.reason === 'checkmate' ? 'Checkmate' : cap(s.reason);
    } else if (game.cinematic || game.cinematicPending) {
      statusEl.textContent = 'Brilliant…';
    } else if (game.thinking) {
      statusEl.textContent = 'Engine thinking…';
    } else {
      statusEl.textContent = `${colorName(game.state.turn)} to move`;
    }
    statusEl.classList.toggle('check', !!(game.status && game.status.check && !game.over));
    $('#hintBtn').disabled = game.over || game.thinking || game.cinematic;
    $('#newBtn').disabled = false;
  }

  function renderAll() {
    renderPieces();
    renderSquares();
    renderPlayers();
    renderMoveList();
    renderAccuracy();
    renderEvalBar();
    renderStatus();
    renderReviewNote();
  }

  /* ------------------------------------------------------------- selection */

  function clearSelection() {
    game.selected = -1;
    game.legal = [];
    renderSquares();
  }

  function selectSquare(sq) {
    const piece = game.state.board[sq];
    if (!piece || colorOf(piece) !== game.state.turn) { clearSelection(); return; }
    game.selected = sq;
    game.legal = E.generateLegalMoves(game.state).filter((m) => m.from === sq);
    renderSquares();
    if (game.legal.length) Sound.select();
  }

  function onBoardClick(e) {
    const sqEl = e.target.closest('.square');
    if (!sqEl) return;
    const sq = +sqEl.dataset.sq;
    if (!canInteract()) return;

    if (game.selected >= 0 && game.selected !== sq) {
      const target = game.legal.find((m) => m.to === sq);
      if (target) { attemptMove(game.selected, sq); return; }
    }
    if (game.selected === sq) { clearSelection(); return; }
    selectSquare(sq);
  }

  function attemptMove(from, to) {
    if (game.puzzleMode) { puzzleAttempt(from, to); return; }
    const legal = E.generateLegalMoves(game.state).filter((m) => m.from === from && m.to === to);
    if (!legal.length) { clearSelection(); return; }
    if (legal.length > 1 && legal[0].promotion) {
      openPromotion(from, to, legal[0].piece);
      return;
    }
    executeMove(legal[0]);
  }

  /* ------------------------------------------------------------- promotion */

  function openPromotion(from, to, piece) {
    game.pendingPromotion = { from, to };
    const modal = $('#promotionModal');
    const options = $('#promoOptions');
    const color = colorOf(piece);
    options.innerHTML = ['q', 'r', 'b', 'n']
      .map((t) => `<button class="promo-option ${color}" data-promo="${t}" type="button" aria-label="Promote to ${t}">${Pieces.svg(t)}</button>`)
      .join('');
    modal.classList.remove('hidden');
    options.querySelector('button').focus();
  }

  function closePromotion() {
    game.pendingPromotion = null;
    $('#promotionModal').classList.add('hidden');
  }

  function choosePromotion(type) {
    if (!game.pendingPromotion) return;
    const { from, to } = game.pendingPromotion;
    const legal = E.generateLegalMoves(game.state).filter(
      (m) => m.from === from && m.to === to && m.promotion === type
    );
    closePromotion();
    if (legal.length) executeMove(legal[0]);
  }

  /* ------------------------------------------------------------- move flow */

  function animateMove(move, done) {
    const moving = piecesLayer.querySelector(`.piece[data-sq="${move.from}"]`);
    const captureSq = move.capturedSq != null && move.capturedSq >= 0 ? move.capturedSq : move.to;
    const captured = move.captured ? piecesLayer.querySelector(`.piece[data-sq="${captureSq}"]`) : null;
    const rc = displayRC(move.to);

    if (captured) {
      FX.capture(move.captured.toLowerCase(), squareEl(captureSq));
      captured.classList.add('shatter', 't-' + move.captured.toLowerCase());
    }
    if (moving) {
      moving.classList.add('moving');
      moving.style.transform = `translate(${rc.col * 100}%, ${rc.row * 100}%)`;
    }
    if (move.castle) {
      const rook = piecesLayer.querySelector(`.piece[data-sq="${move.rookFrom}"]`);
      if (rook) {
        const rrc = displayRC(move.rookTo);
        rook.classList.add('moving');
        rook.style.transform = `translate(${rrc.col * 100}%, ${rrc.row * 100}%)`;
      }
    }
    window.setTimeout(done, 280);
  }

  function executeMove(move) {
    if (game.over) return;
    const beforeFEN = E.toFEN(game.state);
    const san = E.moveToSan(game.state, move);
    const mover = game.state.turn;
    E.makeMove(game.state, move);
    const afterFEN = E.toFEN(game.state);

    const record = {
      san,
      move: {
        from: move.from, to: move.to, promotion: move.promotion,
        piece: move.piece, captured: move.captured, capturedSq: move.capturedSq,
        castle: move.castle, rookFrom: move.rookFrom, rookTo: move.rookTo,
      },
      color: mover,
      fenBefore: beforeFEN,
      fenAfter: afterFEN,
      classification: null,
      ply: game.history.length + 1,
      sanList: game.history.map((h) => h.san).concat(san),
      positionKeyAfter: E.positionKey(game.state),
    };
    game.positions[record.positionKeyAfter] = (game.positions[record.positionKeyAfter] || 0) + 1;
    game.history.push(record);
    game.started = true;
    game.selected = -1;
    game.legal = [];
    game.hint = null;

    if (move.captured) Sound.capture(move.captured.toLowerCase());
    else Sound.move();

    const status = E.getStatus(game.state, game.positions[record.positionKeyAfter]);
    game.status = status;
    if (status.check && !status.over) Sound.check();

    animateMove(move, () => {
      renderPieces();
      renderSquares();
      renderPlayers();
      renderStatus();
    });
    renderMoveList();
    renderStatus();

    if (status.over) {
      game.over = true;
      renderStatus();
      if (game.puzzleMode) {
        // puzzle flow reports the result
      } else if (status.reason === 'checkmate' && !game.mateCinematicPlayed) {
        game.mateCinematicPlayed = true;
        scheduleCheckmateCinematic(record, status);
      } else {
        window.setTimeout(() => showGameOver(status), 750);
      }
    } else if (!game.puzzleMode && game.mode === 'ai' && game.state.turn !== game.playerColor) {
      scheduleAI();
    }

    if (!game.puzzleMode) scheduleAnalysis(record);
  }

  /* ------------------------------------------------------------- AI turn */

  function scheduleAI() {
    if (game.puzzleMode) return;
    if (game.over || game.thinking) return;
    game.thinking = true;
    renderStatus();
    window.setTimeout(function tick() {
      if (game.puzzleMode) { game.thinking = false; renderStatus(); return; }
      if (game.over || !game.thinking) { game.thinking = false; renderStatus(); return; }
      // Give a pending brilliant-move cinematic (or its analysis) the stage first.
      if (game.cinematic || game.cinematicPending || analysisRunning || analysisQueue.length) {
        window.setTimeout(tick, 250);
        return;
      }
      const move = AI.chooseMove(game.state, game.level);
      game.thinking = false;
      if (move) executeMove(move);
      else renderStatus();
    }, 340);
  }

  /* --------------------------------------------------------- classification */

  function scheduleAnalysis(record) {
    analysisQueue.push(record);
    if (!analysisRunning) window.setTimeout(processAnalysisQueue, 80);
  }

  function processAnalysisQueue() {
    if (analysisRunning) return;
    const record = analysisQueue.shift();
    if (!record) return;
    if (!game.history.includes(record)) { processAnalysisQueue(); return; }
    analysisRunning = true;
    try {
      const before = E.fromFEN(record.fenBefore);
      const after = E.fromFEN(record.fenAfter);
      const move = E.findMove(before, record.move.from, record.move.to, record.move.promotion);
      if (!move) throw new Error('move not found');
      const analysis = AI.analyze(before, ANALYSIS_DEPTH);
      const best = analysis.best;
      const playedScore = best && AI.sameMove(move, best.move)
        ? best.score
        : AI.scoreMove(before, move, ANALYSIS_DEPTH).score;
      const cls = AI.classify({
        before, after, move,
        san: record.san,
        analysisBefore: analysis,
        playedScore,
        book: AI.isBook(record.sanList),
        ply: record.ply,
      });
      record.classification = cls;
      renderMoveList();
      renderAccuracy();
      renderEvalBar();
      renderGameReview();
      renderReviewNote();
      if (cls.key === 'brilliant' && record.move.captured && !game.over && game.history[game.history.length - 1] === record) {
        game.cinematicPending = true;
        renderStatus();
        cinematicTimer = window.setTimeout(() => {
          cinematicTimer = null;
          if (game.history[game.history.length - 1] !== record) {
            game.cinematicPending = false;
            renderStatus();
            return;
          }
          triggerCinematic(record);
        }, 650);
      }
    } catch (err) {
      // analysis is best-effort; never break the game over it
      console.error('Analysis failed', err);
    } finally {
      analysisRunning = false;
      if (analysisQueue.length) window.setTimeout(processAnalysisQueue, 30);
    }
  }

  /* ------------------------------------------------------------- cinematic */

  const DEMO = { fen: '4rrk1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', from: 'e2', to: 'e8', san: 'Qxe8' };

  function playDemoCinematic() {
    if (game.cinematic || game.cinematicPending) return;
    const before = E.fromFEN(DEMO.fen);
    const move = E.findMove(before, E.algToSq(DEMO.from), E.algToSq(DEMO.to));
    if (!move) return;
    const after = E.fromFEN(DEMO.fen);
    E.makeMove(after, E.findMove(after, E.algToSq(DEMO.from), E.algToSq(DEMO.to)));
    const analysis = AI.analyze(before, ANALYSIS_DEPTH);
    const playedScore = analysis.best && AI.sameMove(move, analysis.best.move)
      ? analysis.best.score
      : AI.scoreMove(before, move, ANALYSIS_DEPTH).score;
    const cls = AI.classify({
      before, after, move, san: DEMO.san,
      analysisBefore: analysis, playedScore, book: false, ply: 20,
    });
    game.cinematic = true;
    renderStatus();
    Sound.brilliant();
    FX.playDuelCinematic({
      kind: 'brilliant',
      beforeState: E.fromFEN(DEMO.fen),
      afterState: after,
      move,
      san: DEMO.san,
      classification: cls,
      orientation: game.orientation,
    }).then(() => {
      game.cinematic = false;
      renderStatus();
    }).catch(() => {
      game.cinematic = false;
      renderStatus();
    });
  }

  const MATE_DEMO = { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', from: 'a1', to: 'a8' };

  function playMateDemo() {
    if (game.cinematic || game.cinematicPending) return;
    const before = E.fromFEN(MATE_DEMO.fen);
    const move = E.findMove(before, E.algToSq(MATE_DEMO.from), E.algToSq(MATE_DEMO.to));
    if (!move) return;
    const san = E.moveToSan(before, move);
    const after = E.fromFEN(MATE_DEMO.fen);
    E.makeMove(after, E.findMove(after, E.algToSq(MATE_DEMO.from), E.algToSq(MATE_DEMO.to)));
    game.cinematic = true;
    renderStatus();
    Sound.end(true);
    FX.playDuelCinematic({
      kind: 'mate',
      beforeState: E.fromFEN(MATE_DEMO.fen),
      afterState: after,
      move,
      san,
      orientation: game.orientation,
    }).then(() => {
      game.cinematic = false;
      renderStatus();
    }).catch(() => {
      game.cinematic = false;
      renderStatus();
    });
  }

  function triggerCinematic(record) {
    if (game.cinematic || !record.classification) { game.cinematicPending = false; return; }
    const c = record.classification;
    game.cinematic = true;
    game.cinematicPending = false;
    renderStatus();
    const gameOverWasOpen = !$('#gameOverModal').classList.contains('hidden');
    if (gameOverWasOpen) $('#gameOverModal').classList.add('hidden');
    Sound.brilliant();

    const before = E.fromFEN(record.fenBefore);
    const move = E.findMove(before, record.move.from, record.move.to, record.move.promotion) || record.move;

    FX.playDuelCinematic({
      kind: 'brilliant',
      beforeState: before,
      afterState: E.fromFEN(record.fenAfter),
      move,
      san: record.san,
      classification: c,
      orientation: game.orientation,
    }).then(() => {
      game.cinematic = false;
      game.cinematicPending = false;
      renderStatus();
      if (gameOverWasOpen || game.over) {
        if (game.status) showGameOver(game.status);
      } else if (game.mode === 'ai' && game.state.turn !== game.playerColor) {
        scheduleAI();
      }
    }).catch(() => {
      game.cinematic = false;
      game.cinematicPending = false;
      renderStatus();
    });
  }

  /* ------------------------------------------------------------- game over */

  function scheduleCheckmateCinematic(record, status) {
    window.setTimeout(() => {
      if (!game.history.includes(record)) return;
      game.cinematic = true;
      renderStatus();
      const before = E.fromFEN(record.fenBefore);
      const after = E.fromFEN(record.fenAfter);
      const move = E.findMove(before, record.move.from, record.move.to, record.move.promotion) || record.move;
      FX.playDuelCinematic({
        kind: 'mate',
        beforeState: E.fromFEN(record.fenBefore),
        afterState: after,
        move,
        san: record.san,
        orientation: game.orientation,
      }).then(() => {
        game.cinematic = false;
        renderStatus();
        showGameOver(status);
      }).catch((err) => {
        console.error('Checkmate cinematic failed', err);
        game.cinematic = false;
        renderStatus();
        showGameOver(status);
      });
    }, 700);
  }

  function showGameOver(status) {
    if (game.cinematic) return;
    const modal = $('#gameOverModal');
    const title = $('#goTitle');
    const sub = $('#goSub');
    const kicker = $('#goKicker');
    let heading = 'Game over';
    let line = '';

    if (status.reason === 'checkmate') {
      heading = 'Checkmate';
      const winner = status.winner;
      if (game.mode === 'ai') line = winner === game.playerColor ? 'You win' : 'Engine wins';
      else line = `${colorName(winner)} wins`;
      Sound.end(game.mode !== 'ai' || winner === game.playerColor);
    } else if (status.reason === 'stalemate') {
      heading = 'Stalemate';
      line = 'Draw';
      Sound.end(false);
    } else {
      heading = 'Draw';
      line = cap(status.reason);
      Sound.end(false);
    }
    kicker.textContent = status.reason === 'checkmate' ? 'Game over' : 'Result';
    title.textContent = heading;
    sub.textContent = line;
    renderAccuracy();
    renderGameReview();
    modal.classList.remove('hidden');
  }

  /* --------------------------------------------------------- move / game review */

  function renderReviewNote() {
    const el = $('#reviewNote');
    if (!el) return;
    if (!reviewing()) { el.hidden = true; return; }
    const rec = game.history[game.reviewIndex];
    const note = AI.reviewNote(rec);
    el.hidden = false;
    el.innerHTML = `<div class="review-note-head">
        <span class="cls-chip" style="background:${note.color}">${note.icon}</span>
        <strong>${note.title}</strong>
        ${note.accuracy != null ? `<span class="review-acc">${Math.round(note.accuracy)}% accuracy</span>` : ''}
      </div>
      <p>${note.text}</p>`;
  }

  function renderGameReview() {
    const el = $('#goReview');
    if (!el) return;
    const recs = game.history.filter((h) => h.classification);
    if (!recs.length) { el.innerHTML = ''; return; }
    const counts = {};
    for (const rec of recs) counts[rec.classification.key] = (counts[rec.classification.key] || 0) + 1;
    const order = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];
    const chips = order.filter((k) => counts[k]).map((k) => {
      const c = AI.CLASSIFICATIONS[k];
      return `<span class="go-chip" style="--c:${c.color}"><i>${c.icon}</i>${c.label} ×${counts[k]}</span>`;
    }).join('');
    const rank = { brilliant: 6, great: 5, best: 4, excellent: 3, good: 2, book: 1 };
    const best = recs.slice().sort((a, b) => (rank[b.classification.key] || 0) - (rank[a.classification.key] || 0))[0];
    const worst = recs.slice().sort((a, b) => (b.classification.winLoss || 0) - (a.classification.winLoss || 0))[0];
    const last = recs[recs.length - 1];
    const moments = [];
    const seen = new Set();
    for (const [rec, tag] of [[last, 'Final move'], [best, 'Best moment'], [worst, 'Biggest swing']]) {
      if (!rec || seen.has(rec)) continue;
      seen.add(rec);
      const note = AI.reviewNote(rec);
      moments.push(`<div class="go-moment">
          <div class="go-moment-head">
            <span class="go-moment-tag">${tag}</span>
            <span class="go-moment-move">${Math.ceil(rec.ply / 2)}${rec.color === 'w' ? '.' : '…'} ${rec.san}</span>
            <span class="cls-chip" style="background:${note.color}">${note.icon}</span>
          </div>
          <p>${note.text}</p>
        </div>`);
    }
    el.innerHTML = `<div class="go-review-stats">${chips}</div><div class="go-moments">${moments.join('')}</div>`;
  }

  /* --------------------------------------------------------------- puzzles */

  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

  function moveKey(m) {
    return E.sqToAlg(m.from) + E.sqToAlg(m.to) + (m.promotion || '');
  }

  function puzzleStats() {
    if (!game.puzzleStats) {
      let best = 0;
      try { best = +(localStorage.getItem('gambit.puzzleBest') || 0) || 0; } catch (e) { /* ignore */ }
      game.puzzleStats = { streak: 0, best };
    }
    return game.puzzleStats;
  }

  function snapshotGame() {
    return {
      fen: E.toFEN(game.state),
      history: game.history.slice(),
      positions: Object.assign({}, game.positions),
      over: game.over,
      status: game.status,
      mode: game.mode,
      reviewIndex: game.reviewIndex,
      mateCinematicPlayed: game.mateCinematicPlayed,
      orientation: game.orientation,
      playerColor: game.playerColor,
    };
  }

  function restoreGame(s) {
    if (!s) return;
    game.state = E.fromFEN(s.fen);
    game.history = s.history;
    game.positions = s.positions;
    game.over = s.over;
    game.status = s.status;
    game.mode = s.mode;
    game.reviewIndex = s.reviewIndex;
    game.mateCinematicPlayed = s.mateCinematicPlayed;
    game.orientation = s.orientation;
    game.playerColor = s.playerColor;
    game.selected = -1;
    game.legal = [];
    game.thinking = false;
    game.hint = null;
    game.cinematic = false;
    game.cinematicPending = false;
  }

  function startPuzzle(diff) {
    const pool = (window.PUZZLES || []).filter((p) => !diff || p.difficulty === diff);
    if (!pool.length) return;
    const prevId = game.puzzle && game.puzzle.def.id;
    let def = pool[Math.floor(Math.random() * pool.length)];
    for (let i = 0; i < 10 && def.id === prevId; i++) def = pool[Math.floor(Math.random() * pool.length)];
    game.puzzleDifficulty = diff || 'easy';
    const solverColor = E.fromFEN(def.fen).turn;
    game.puzzle = { def, step: 0, attempts: 0, hintUsed: false, solved: false, busy: false, solverColor, hint: null, message: '' };
    game.state = E.fromFEN(def.fen);
    game.history = [];
    game.positions = {};
    game.positions[E.positionKey(game.state)] = 1;
    game.over = false;
    game.selected = -1;
    game.legal = [];
    game.status = E.getStatus(game.state, 1);
    game.reviewIndex = null;
    game.hint = null;
    game.orientation = solverColor;
    buildBoard();
    renderAll();
    renderPuzzlePanel();
  }

  function renderPuzzlePanel(override) {
    const panel = $('#puzzlePanel');
    if (!panel || !game.puzzleMode || !game.puzzle) return;
    const p = game.puzzle;
    const stats = puzzleStats();
    $('#puzzleTheme').textContent = p.def.theme;
    $('#puzzleMeta').textContent = 'Puzzle · ' + cap(p.def.difficulty);
    $('#puzzleStreak').textContent = stats.streak;
    $('#puzzleBest').textContent = stats.best;
    $('#puzzleAttempts').textContent = Math.min(3, p.attempts) + '/3';
    const msg = $('#puzzleMsg');
    const text = override || p.message || (p.solved
      ? 'Solved!'
      : game.state.turn === p.solverColor
        ? 'Find the best move for ' + colorName(p.solverColor) + '.'
        : 'Watch the reply…');
    msg.textContent = text;
    msg.classList.toggle('good', !!p.solved);
    msg.classList.toggle('bad', !p.solved && p.attempts > 0);
    const hintEl = $('#puzzleHint');
    if (p.hint) { hintEl.hidden = false; hintEl.textContent = 'Hint: ' + p.hint; }
    else hintEl.hidden = true;
    $('#puzzleNextBtn').hidden = !p.solved;
    $$('#puzzleDiffs button').forEach((b) => b.classList.toggle('active', b.dataset.diff === game.puzzleDifficulty));
  }

  function wrongSquare(sq) {
    const el = boardEl.querySelector('.square[data-sq="' + sq + '"]');
    if (!el) return;
    el.classList.add('wrong');
    window.setTimeout(() => el.classList.remove('wrong'), 520);
    if (window.Sound) Sound.error();
  }

  function puzzleAttempt(from, to) {
    const p = game.puzzle;
    if (!p || p.solved || p.busy) return;
    const legal = E.generateLegalMoves(game.state).filter((m) => m.from === from && m.to === to);
    if (!legal.length) { clearSelection(); return; }
    const expected = p.def.solution[p.step];
    const match = legal.find((m) => moveKey(m) === expected);

    if (match) {
      p.busy = true;
      p.message = '';
      p.hint = null;
      game.hint = null;
      p.step++;
      executeMove(match);
      window.setTimeout(puzzleAdvance, 450);
      return;
    }

    // a different move that still delivers mate counts as a solution
    const probe = E.clone(game.state);
    const probeMove = E.findMove(probe, from, to, legal[0].promotion);
    if (probeMove) {
      E.makeMove(probe, probeMove);
      const probeStatus = E.getStatus(probe, 1);
      if (probeStatus.over && probeStatus.reason === 'checkmate') {
        p.busy = true;
        p.step = p.def.solution.length;
        executeMove(legal[0]);
        window.setTimeout(puzzleSolved, 500);
        return;
      }
    }

    // wrong move: play it out, let the engine punish it, then rewind
    p.busy = true;
    p.message = '';
    const snap = {
      fen: E.toFEN(game.state),
      history: game.history.slice(),
      positions: Object.assign({}, game.positions),
      status: game.status,
      over: game.over,
    };
    executeMove(legal[0]);

    window.setTimeout(() => {
      let replySan = '';
      const reply = AI.chooseMove(game.state, 'hard');
      if (reply) {
        replySan = E.moveToSan(game.state, reply);
        executeMove(reply);
      }
      window.setTimeout(() => {
        game.state = E.fromFEN(snap.fen);
        game.history = snap.history;
        game.positions = snap.positions;
        game.status = snap.status;
        game.over = snap.over;
        game.selected = -1;
        game.legal = [];
        p.busy = false;
        p.attempts++;
        if (p.attempts >= 3 && !p.hintUsed) {
          p.hintUsed = true;
          puzzleStats().streak = 0;
          const fromSq = E.algToSq(expected.slice(0, 2));
          const piece = game.state.board[fromSq];
          p.hint = piece
            ? 'move the ' + PIECE_NAMES[piece.toLowerCase()] + ' on ' + E.sqToAlg(fromSq)
            : 'look at ' + E.sqToAlg(fromSq);
          game.hint = { from: fromSq, to: fromSq };
        }
        p.message = replySan
          ? replySan + ' punishes that. Try again.'
          : 'Not quite, try again.';
        renderAll();
        renderPuzzlePanel();
      }, 900);
    }, 600);
  }

  function puzzleAdvance() {
    const p = game.puzzle;
    if (!p) return;
    if (p.step >= p.def.solution.length || (game.status && game.status.over)) { puzzleSolved(); return; }
    const expected = p.def.solution[p.step];
    const reply = E.generateLegalMoves(game.state).find((m) => moveKey(m) === expected);
    if (!reply) { puzzleSolved(); return; }
    p.step++;
    executeMove(reply);
    window.setTimeout(() => {
      if (!game.puzzle) return;
      if (game.puzzle.step >= game.puzzle.def.solution.length || (game.status && game.status.over)) puzzleSolved();
      else { game.puzzle.busy = false; renderPuzzlePanel(); }
    }, 500);
  }

  function puzzleSolved() {
    const p = game.puzzle;
    if (!p || p.solved) return;
    p.solved = true;
    p.busy = false;
    const stats = puzzleStats();
    if (!p.hintUsed) stats.streak++;
    if (stats.streak > stats.best) {
      stats.best = stats.streak;
      try { localStorage.setItem('gambit.puzzleBest', String(stats.best)); } catch (e) { /* ignore */ }
    }
    if (window.Sound) Sound.end(true);
    renderPuzzlePanel('Solved! ' + (p.hintUsed ? 'The streak was reset by the hint.' : 'Streak +1.'));
  }

  /* ------------------------------------------------------------- controls */

  function newGame() {
    game.state = E.fromFEN(START);
    game.history = [];
    game.over = false;
    game.status = null;
    game.selected = -1;
    game.legal = [];
    game.thinking = false;
    game.cinematic = false;
    game.hint = null;
    game.started = false;
    game.pendingPromotion = null;
    game.reviewIndex = null;
    game.cinematicPending = false;
    game.mateCinematicPlayed = false;
    if (cinematicTimer) { clearTimeout(cinematicTimer); cinematicTimer = null; }
    analysisQueue.length = 0;
    startPositions();
    $('#gameOverModal').classList.add('hidden');
    $('#promotionModal').classList.add('hidden');
    buildBoard();
    renderAll();
    if (game.mode === 'ai' && game.playerColor === 'b') scheduleAI();
  }

  function hint() {
    if (game.over || game.thinking || game.cinematic) return;
    if (game.mode === 'ai' && game.state.turn !== game.playerColor) return;
    const analysis = AI.analyze(game.state, ANALYSIS_DEPTH);
    if (!analysis.best) return;
    game.hint = { from: analysis.best.move.from, to: analysis.best.move.to };
    renderSquares();
    window.setTimeout(() => {
      game.hint = null;
      renderSquares();
    }, 2600);
  }

  function flip() {
    if (game.cinematic) return;
    game.orientation = other(game.orientation);
    buildBoard();
    renderAll();
  }

  function setMode(mode) {
    if (mode === 'puzzle') {
      if (!game.puzzleMode) {
        game.puzzleSaved = snapshotGame();
        game.puzzleMode = true;
        game.mode = 'puzzle';
        game.thinking = false;
        puzzleStats();
        startPuzzle(game.puzzleDifficulty || 'easy');
      }
    } else if (game.puzzleMode) {
      game.puzzleMode = false;
      game.puzzle = null;
      const saved = game.puzzleSaved;
      game.puzzleSaved = null;
      restoreGame(saved);
      game.mode = mode;
      buildBoard();
      renderAll();
    } else {
      game.mode = mode;
    }
    $$('#modeSwitch button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    $('#difficultyRow').style.display = mode === 'ai' ? '' : 'none';
    const panel = document.querySelector('.panel');
    if (panel) panel.classList.toggle('puzzle-on', mode === 'puzzle');
    const pp = $('#puzzlePanel');
    if (pp) pp.hidden = mode !== 'puzzle';
    renderPlayers();
    renderStatus();
    if (mode === 'ai' && !game.puzzleMode && !game.over && game.state.turn !== game.playerColor) scheduleAI();
  }

  function setLevel(level) {
    game.level = level;
    try { localStorage.setItem('gambit.level', level); } catch (e) { /* ignore */ }
    renderPlayers();
  }

  function toggleSound() {
    game.soundOn = !game.soundOn;
    Sound.setEnabled(game.soundOn);
    soundBtn.classList.toggle('muted', !game.soundOn);
    try { localStorage.setItem('gambit.sound', game.soundOn ? '1' : '0'); } catch (e) { /* ignore */ }
    if (game.soundOn) Sound.select();
  }

  /* ---------------------------------------------------------------- init */

  function init() {
    boardEl = $('#board');
    piecesLayer = $('#pieces');
    fxCanvas = $('#fx');
    moveListEl = $('#moveList');
    statusEl = $('#statusText');
    evalFill = $('#evalFill');
    soundBtn = $('#soundBtn');

    let theme = 'midnight';
    try {
      if (localStorage.getItem('gambit.sound') === '0') game.soundOn = false;
      const lvl = localStorage.getItem('gambit.level');
      if (lvl) game.level = lvl;
      theme = localStorage.getItem('gambit.theme') || 'midnight';
    } catch (e) { /* ignore */ }
    document.documentElement.dataset.theme = theme;
    const themeSelect = $('#themeSelect');
    if (themeSelect) {
      themeSelect.value = theme;
      themeSelect.addEventListener('change', (e) => {
        document.documentElement.dataset.theme = e.target.value;
        try { localStorage.setItem('gambit.theme', e.target.value); } catch (err) { /* ignore */ }
        Sound.select();
      });
    }

    Sound.setEnabled(game.soundOn);
    soundBtn.classList.toggle('muted', !game.soundOn);
    $('#difficulty').value = game.level;

    startPositions();
    buildBoard();
    FX.init(fxCanvas);
    renderAll();

    boardEl.addEventListener('click', onBoardClick);
    $('#modeSwitch').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) setMode(b.dataset.mode);
    });
    $('#difficulty').addEventListener('change', (e) => setLevel(e.target.value));
    $('#newBtn').addEventListener('click', newGame);
    $('#goNewBtn').addEventListener('click', newGame);
    $('#goCloseBtn').addEventListener('click', () => {
      $('#gameOverModal').classList.add('hidden');
      if (game.history.length) {
        game.reviewIndex = 0;
        renderAll();
      }
    });
    $('#hintBtn').addEventListener('click', hint);

    moveListEl.addEventListener('click', (e) => {
      const cell = e.target.closest('.move-ply[data-idx]');
      if (!cell) return;
      const idx = +cell.dataset.idx;
      game.reviewIndex = game.reviewIndex === idx ? null : idx;
      renderAll();
    });
    $('#reviewLiveBtn').addEventListener('click', () => {
      game.reviewIndex = null;
      renderAll();
    });
    $('#puzzleDiffs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-diff]');
      if (!b) return;
      startPuzzle(b.dataset.diff);
    });
    $('#puzzleNewBtn').addEventListener('click', () => {
      puzzleStats().streak = 0;
      startPuzzle(game.puzzleDifficulty || 'easy');
    });
    $('#puzzleNextBtn').addEventListener('click', () => startPuzzle(game.puzzleDifficulty || 'easy'));

    const legendOrder = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder'];
    $('#legendGrid').innerHTML = legendOrder
      .map((k) => {
        const c = AI.CLASSIFICATIONS[k];
        return `<span class="legend-item"><i class="cls-chip" style="background:${c.color}">${c.icon}</i>${c.label}</span>`;
      })
      .join('');
    $('#legendToggle').addEventListener('click', () => {
      const legend = $('#legend');
      legend.classList.toggle('collapsed');
      $('#legendToggle').setAttribute('aria-expanded', String(!legend.classList.contains('collapsed')));
    });
    $('#flipBtn').addEventListener('click', flip);
    $('#demoBtn').addEventListener('click', playDemoCinematic);
    $('#mateBtn').addEventListener('click', playMateDemo);
    soundBtn.addEventListener('click', toggleSound);

    $('#promoOptions').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-promo]');
      if (b) choosePromotion(b.dataset.promo);
    });
    $('#promotionModal').addEventListener('click', (e) => {
      if (e.target === $('#promotionModal')) closePromotion();
    });
    $('#gameOverModal').addEventListener('click', (e) => {
      if (e.target === $('#gameOverModal')) $('#gameOverModal').classList.add('hidden');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (reviewing()) {
          game.reviewIndex = null;
          renderAll();
          return;
        }
        closePromotion();
        $('#gameOverModal').classList.add('hidden');
      }
    });

    // Debug / demo hook (also handy for showcasing the cinematic).
    window.__GAMBIT__ = {
      game,
      executeMove,
      triggerCinematic,
      playDemoCinematic,
      newGame,
      renderAll,
      renderPuzzlePanel,
      startPuzzle,
      analyze: (fen, depth) => AI.analyze(E.fromFEN(fen || E.START_FEN), depth || 3),
      classify: (fen, from, to, promo) => {
        const before = E.fromFEN(fen);
        const move = E.findMove(before, E.algToSq(from), E.algToSq(to), promo);
        if (!move) return null;
        const after = E.clone(before);
        E.makeMove(after, E.findMove(after, E.algToSq(from), E.algToSq(to), promo));
        const san = E.moveToSan(before, move);
        const analysis = AI.analyze(before, ANALYSIS_DEPTH);
        const score = AI.sameMove(move, analysis.best.move) ? analysis.best.score : AI.scoreMove(before, move, ANALYSIS_DEPTH).score;
        return AI.classify({
          before, after, move, san, analysisBefore: analysis, playedScore: score,
          book: false, ply: 20,
        });
      },
      loadFen: (fen) => {
        game.state = E.fromFEN(fen);
        game.history = [];
        game.over = false;
        game.selected = -1;
        game.legal = [];
        game.status = E.getStatus(game.state, 1);
        startPositions();
        buildBoard();
        renderAll();
      },
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
