/*
 * GAMBIT effects
 * Canvas particles, per-piece capture flourishes and the 3D brilliant-move
 * cinematic. The real position is laid out on a perspective 3D board with
 * every standing piece on it, then the camera dives in and the moving piece
 * duels the piece it took down.
 *
 * Pieces are painted as an upright layer above the tilted board, positioned
 * from the board's projected square geometry. That keeps the 3D look without
 * depending on nested preserve-3d sorting, which some browsers get wrong.
 */
(function (root) {
  'use strict';

  const PIECE_NAME = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');

  const CAPTURE_FX = {
    p: { count: 24, colors: ['#d9c39a', '#b99a6c', '#94764e', '#efe2c4'], speed: [0.7, 2.6], size: [1.4, 3.6], gravity: 0.055, life: [320, 720], shape: 'circle', lift: 0.9, drag: 0.985 },
    n: { count: 34, colors: ['#ffb35c', '#f08a3c', '#ffd9a0', '#ffe9c9'], speed: [1.4, 4.4], size: [1.4, 3.4], gravity: 0.02, life: [380, 880], shape: 'spark', lift: 1.4, drag: 0.975 },
    b: { count: 38, colors: ['#d8ccff', '#b3a0ff', '#ffffff', '#8f7bff'], speed: [0.8, 3.1], size: [1.4, 3.2], gravity: -0.028, life: [550, 1200], shape: 'diamond', lift: 1.1, drag: 0.982 },
    r: { count: 36, colors: ['#c2baac', '#948b7e', '#ddd7cc', '#6f675c'], speed: [1.2, 4.6], size: [2, 5.4], gravity: 0.16, life: [450, 1000], shape: 'square', lift: 1.6, drag: 0.988 },
    q: { count: 48, colors: ['#ffe08a', '#ffc857', '#fff3c4', '#ff9f6e', '#ffe9b0'], speed: [1.2, 5.2], size: [1.4, 4], gravity: 0.02, life: [550, 1250], shape: 'spark', lift: 1.2, drag: 0.98 },
    k: { count: 64, colors: ['#ff8a7a', '#ff5f4a', '#ffd166', '#ffffff'], speed: [1.5, 6], size: [1.8, 5], gravity: 0.08, life: [650, 1400], shape: 'spark', lift: 1.8, drag: 0.985 },
  };

  const WEAPON = { p: 'fists', n: 'sword', b: 'staff', r: 'cannon', q: 'blades', k: 'greatsword' };

  const WEAPONS = {
    fists: `<svg viewBox="0 0 100 100">
      <g stroke="#3f2d1a" stroke-width="3.4" stroke-linejoin="round" fill="#c9a86a">
        <path d="M24 60 q-2-17 15-19 h22 q17 2 15 19 v9 q-2 17 -17 17 H41 q-15 0 -17-17z"/>
        <path d="M31 44 v-8 q0-7 7-7 t7 7 v8"/>
        <path d="M45 41 v-12 q0-7 7-7 t7 7 v12"/>
        <path d="M59 44 v-8 q0-7 7-7 t7 7 v8"/>
      </g>
      <path d="M36 63 h29 M36 72 h29" stroke="#8a6a3d" stroke-width="3" stroke-linecap="round" fill="none"/>
    </svg>`,
    sword: `<svg viewBox="0 0 100 100">
      <g transform="rotate(36 50 50)">
        <path d="M50 5 L57 20 V59 H43 V20 Z" fill="#e8edf3" stroke="#7d8794" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M50 11 V56" stroke="#ffffff" stroke-width="1.4" opacity=".75"/>
        <rect x="33" y="59" width="34" height="6" rx="3" fill="#c9a86a" stroke="#6b4a2f" stroke-width="2"/>
        <rect x="46.2" y="65" width="7.6" height="17" rx="3.2" fill="#6b4a2f"/>
        <circle cx="50" cy="85" r="5" fill="#c9a86a" stroke="#6b4a2f" stroke-width="2"/>
      </g>
    </svg>`,
    greatsword: `<svg viewBox="0 0 100 100">
      <g transform="rotate(40 50 50)">
        <path d="M50 2 L60 22 V58 H40 V22 Z" fill="#f2f5f8" stroke="#7d8794" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M50 8 V56" stroke="#ffffff" stroke-width="1.6" opacity=".8"/>
        <path d="M28 58 H72" stroke="#c9a86a" stroke-width="7" stroke-linecap="round"/>
        <path d="M34 58 q16 8 32 0" stroke="#6b4a2f" stroke-width="2" fill="none"/>
        <rect x="45" y="62" width="10" height="20" rx="4" fill="#6b4a2f"/>
        <circle cx="50" cy="86" r="6" fill="#c9a86a" stroke="#6b4a2f" stroke-width="2"/>
      </g>
    </svg>`,
    blades: `<svg viewBox="0 0 100 100">
      <g transform="rotate(36 50 50) translate(-8 0)">
        <path d="M50 6 L56 20 V52 H44 V20 Z" fill="#e8edf3" stroke="#7d8794" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="35" y="52" width="30" height="5.4" rx="2.7" fill="#c9a86a" stroke="#6b4a2f" stroke-width="1.8"/>
        <rect x="46.4" y="57" width="7.2" height="15" rx="3" fill="#6b4a2f"/>
      </g>
      <g transform="rotate(-30 50 50) translate(10 6)">
        <path d="M50 6 L56 20 V52 H44 V20 Z" fill="#dfe9f3" stroke="#7d8794" stroke-width="2.4" stroke-linejoin="round"/>
        <rect x="35" y="52" width="30" height="5.4" rx="2.7" fill="#c9a86a" stroke="#6b4a2f" stroke-width="1.8"/>
        <rect x="46.4" y="57" width="7.2" height="15" rx="3" fill="#6b4a2f"/>
      </g>
    </svg>`,
    staff: `<svg viewBox="0 0 100 100">
      <path d="M22 90 L70 30" stroke="#6b4a2f" stroke-width="7" stroke-linecap="round"/>
      <path d="M22 90 L70 30" stroke="#8a6a45" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>
      <circle cx="75" cy="22" r="13" fill="#b7a6ff" opacity=".8"/>
      <circle cx="75" cy="22" r="7" fill="#e8e2ff"/>
      <circle cx="75" cy="22" r="3" fill="#ffffff"/>
      <path d="M75 5 v6 M88 12 l-4 4 M92 22 h-6 M62 10 l4 4" stroke="#d8ccff" stroke-width="2" stroke-linecap="round" opacity=".8"/>
    </svg>`,
    cannon: `<svg viewBox="0 0 100 100">
      <g stroke="#1e1c1a" stroke-width="3" stroke-linejoin="round">
        <rect x="10" y="44" width="56" height="16" rx="7" fill="#57534e"/>
        <rect x="60" y="39" width="26" height="26" rx="5" fill="#3d3b38"/>
        <path d="M20 60 q-9 9 2 17 h22 l-5-17z" fill="#6b4a2f"/>
        <circle cx="37" cy="70" r="9" fill="#3d3b38"/>
        <circle cx="37" cy="70" r="3.4" fill="#8a857e"/>
      </g>
      <path d="M88 52 h9 M88 46 h5 M88 58 h5" stroke="#ffd166" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>
    </svg>`,
    hammer: `<svg viewBox="0 0 100 100">
      <g stroke="#2b2926" stroke-width="3" stroke-linejoin="round">
        <rect x="44" y="28" width="11" height="64" rx="5" fill="#6b4a2f"/>
        <rect x="18" y="8" width="64" height="28" rx="7" fill="#8a8f98"/>
        <rect x="13" y="15" width="9" height="14" rx="3" fill="#5b6068"/>
        <rect x="78" y="15" width="9" height="14" rx="3" fill="#5b6068"/>
      </g>
      <path d="M28 16 h20" stroke="#c8cdd4" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  };

  const rand = ([a, b]) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  /* ------------------------------------------------------------ particles */

  function createParticles(canvas) {
    const ctx = canvas.getContext('2d');
    let particles = [];
    let raf = null;
    let w = 0;
    let h = 0;
    let dpr = 1;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(2, root.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function start() {
      if (!raf) raf = requestAnimationFrame(tick);
    }

    function draw(p, alpha) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'square') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else if (p.shape === 'diamond') {
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.PI / 4 + p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        ctx.lineWidth = p.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function tick() {
      ctx.clearRect(0, 0, w, h);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 16.7;
        if (p.life >= p.max) { particles.splice(i, 1); continue; }
        p.vy += p.gravity;
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;
        const t = p.life / p.max;
        draw(p, 1 - t * t);
      }
      if (particles.length) raf = requestAnimationFrame(tick);
      else { raf = null; ctx.clearRect(0, 0, w, h); }
    }

    function spawn(x, y, type, scale) {
      const cfg = CAPTURE_FX[type] || CAPTURE_FX.p;
      resize();
      const count = Math.round(cfg.count * scale);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = rand(cfg.speed) * (0.55 + Math.random() * 0.9) * scale;
        particles.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - rand([0.2, cfg.lift]),
          gravity: cfg.gravity,
          drag: cfg.drag,
          life: 0,
          max: rand(cfg.life),
          size: rand(cfg.size) * Math.max(0.8, scale),
          color: pick(cfg.colors),
          shape: cfg.shape,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.22,
        });
      }
      start();
    }

    function clear() {
      particles = [];
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      ctx.clearRect(0, 0, w, h);
    }

    return { resize, spawn, clear };
  }

  /* -------------------------------------------------------- board effects */

  let boardParticles = null;
  let boardFrame = null;

  function init(canvas) {
    boardFrame = canvas.parentElement;
    boardParticles = createParticles(canvas);
    boardParticles.resize();
    let t = null;
    root.addEventListener('resize', () => {
      clearTimeout(t);
      t = setTimeout(() => boardParticles.resize(), 120);
    });
  }

  function squareCenter(squareEl) {
    const frameRect = boardFrame.getBoundingClientRect();
    const r = squareEl.getBoundingClientRect();
    return {
      x: r.left - frameRect.left + r.width / 2,
      y: r.top - frameRect.top + r.height / 2,
      size: r.width,
    };
  }

  function addFlashAt(pos, type) {
    const flash = document.createElement('div');
    flash.className = 'capture-flash t-' + type;
    const s = pos.size * 1.5;
    flash.style.left = pos.x - s / 2 + 'px';
    flash.style.top = pos.y - s / 2 + 'px';
    flash.style.width = s + 'px';
    flash.style.height = s + 'px';
    boardFrame.appendChild(flash);
    const wave = document.createElement('div');
    wave.className = 'shockwave t-' + type;
    const ws = pos.size * 0.9;
    wave.style.left = pos.x - ws / 2 + 'px';
    wave.style.top = pos.y - ws / 2 + 'px';
    wave.style.width = ws + 'px';
    wave.style.height = ws + 'px';
    boardFrame.appendChild(wave);
    setTimeout(() => { flash.remove(); wave.remove(); }, 900);
  }

  function capture(type, squareEl) {
    if (!boardParticles || !squareEl) return;
    const pos = squareCenter(squareEl);
    boardParticles.spawn(pos.x, pos.y, type, Math.max(0.75, pos.size / 68));
    addFlashAt(pos, type);
  }

  /* ----------------------------------------------------------- cinematic */

  function uiRC(sq, orientation) {
    const rank = sq >> 4;
    const file = sq & 7;
    if (orientation === 'w') return { row: 7 - rank, col: file };
    return { row: rank, col: 7 - file };
  }

  const CAPTIONS = {
    p: 'A pawn thrown onto the pyre.',
    n: 'The knight leaps into the fire.',
    b: 'A bishop given, and the light pours in.',
    r: 'The rook falls so the attack can rise.',
    q: 'The queen, offered like a crown.',
    k: 'The king walks into the storm.',
  };

  function formatEval(cp) {
    if (cp == null) return '–';
    if (Math.abs(cp) > 90000) return 'Mate';
    const v = cp / 100;
    return (v > 0 ? '+' : '') + v.toFixed(1);
  }

  function actorMarkup(type, weaponKey) {
    const weapon = weaponKey
      ? `<div class="weapon weapon-${weaponKey}">${WEAPONS[weaponKey] || WEAPONS.sword}</div>`
      : '';
    return `<div class="actor-shadow"></div><div class="actor-body"><div class="actor-piece">${root.Pieces.svg(type)}</div>${weapon}</div>`;
  }

  function playCinematic(opts) {
    return new Promise((resolve) => {
      const E = root.ChessEngine;
      const { beforeState, move, san, classification, orientation } = opts;
      const rootEl = document.getElementById('cinematicRoot');
      if (!rootEl) { resolve(); return; }

      const orientationFinal = orientation || 'w';
      const board = beforeState.board;
      const capturedType = move.captured ? move.captured.toLowerCase() : null;
      const movedType = move.piece.toLowerCase();
      const moverColor = colorOf(move.piece);
      const defenderColor = other(moverColor);

      let defenderType = capturedType;
      let defenderSq = move.capturedSq != null && move.capturedSq >= 0 ? move.capturedSq : -1;
      if (!defenderType) {
        const after = E.clone(beforeState);
        const mm = E.findMove(after, move.from, move.to, move.promotion);
        if (mm) {
          E.makeMove(after, E.findMove(after, move.from, move.to, move.promotion));
          const reply = E.generateLegalMoves(after).find((r) => r.to === move.to && r.captured);
          if (reply) { defenderType = reply.piece.toLowerCase(); defenderSq = reply.from; }
        }
      }
      if (!defenderType) {
        let best = Infinity;
        for (let sq = 0; sq < 128; sq++) {
          if (!E.valid(sq) || !board[sq] || colorOf(board[sq]) === moverColor) continue;
          const d = Math.abs((sq & 7) - (move.to & 7)) + Math.abs((sq >> 4) - (move.to >> 4));
          if (d < best) { best = d; defenderSq = sq; defenderType = board[sq].toLowerCase(); }
        }
      }
      if (!defenderType) defenderType = 'k';

      const material = E.materialCount(board, 'w');
      const materialB = E.materialCount(board, 'b');
      const diff = material.total - materialB.total;
      let pieceCount = 0;
      for (let sq = 0; sq < 128; sq++) if (E.valid(sq) && board[sq]) pieceCount++;

      const targetRC = uiRC(move.to, orientationFinal);
      const stageRow = targetRC.row < 7 ? targetRC.row + 1 : targetRC.row - 1;

      const squares = [];
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const sq = orientationFinal === 'w' ? (7 - row) * 16 + col : row * 16 + (7 - col);
          const light = ((sq & 7) + (sq >> 4)) % 2 === 0;
          squares.push(`<div class="cine-sq ${light ? 'light' : 'dark'}" data-sq="${sq}"></div>`);
        }
      }

      const caption = CAPTIONS[movedType] || 'A moment worth pausing for.';
      const evalText = formatEval(classification && classification.evalWhite);
      const materialText = diff === 0 ? 'level' : (diff > 0 ? '+' : '') + (diff / 100).toFixed(0);

      const cine = document.createElement('div');
      cine.className = 'cinematic cine-board3d';
      cine.setAttribute('role', 'dialog');
      cine.setAttribute('aria-label', 'Brilliant move cinematic');
      cine.innerHTML = `
        <div class="cine-grain"></div>
        <div class="cine-bar top"></div>
        <div class="cine-bar bottom"></div>
        <div class="cine-inner">
          <div class="cine-stage">
            <div class="b3-zoom">
              <div class="b3-board">
                <div class="b3-squares">${squares.join('')}</div>
              </div>
              <div class="b3-actors"></div>
            </div>
            <div class="b3-dim"></div>
            <canvas class="cine-canvas"></canvas>
          </div>
          <div class="cine-text">
            <h2 class="cine-title">BRILLIANT</h2>
            <p class="cine-sub"><span class="san">${san}</span> &nbsp;·&nbsp; ${PIECE_NAME[movedType]} sacrifice${capturedType ? ' · takes ' + PIECE_NAME[capturedType] : ''}</p>
            <p class="cine-caption">${caption}</p>
            <div class="cine-stat">
              <span>Pieces on board <b>${pieceCount}</b></span>
              <span>Material <b>${materialText}</b></span>
              <span>Eval <b>${evalText}</b></span>
            </div>
          </div>
        </div>
        <div class="cine-skip">Click to continue</div>
      `;

      rootEl.appendChild(cine);
      const zoomEl = cine.querySelector('.b3-zoom');
      const actorsLayer = cine.querySelector('.b3-actors');
      const stageEl = cine.querySelector('.cine-stage');
      const canvas = cine.querySelector('.cine-canvas');
      const particles = createParticles(canvas);

      const timers = [];
      let finished = false;
      let watchdog = null;
      const T = (delay, fn) => timers.push(setTimeout(() => {
        if (finished) return;
        try { fn(); } catch (err) { console.error('Cinematic step failed', err); finish(); }
      }, delay));
      const finish = () => {
        if (finished) return;
        finished = true;
        if (watchdog) clearTimeout(watchdog);
        timers.forEach(clearTimeout);
        cine.classList.remove('visible');
        cine.removeEventListener('click', finish);
        document.removeEventListener('keydown', onKey);
        setTimeout(() => {
          cine.remove();
          particles.clear();
          resolve();
        }, 550);
      };
      const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(); };
      cine.addEventListener('click', finish);
      document.addEventListener('keydown', onKey);
      watchdog = setTimeout(finish, 15000);

      const burstAt = (el, type, scale, lift) => {
        if (!el) return;
        const cRect = canvas.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        particles.spawn(
          r.left - cRect.left + r.width / 2,
          r.top - cRect.top + r.height / 2 - r.height * (lift || 0),
          type, scale
        );
      };

      const FIGHT_START = 1900;
      const FIGHT_DUR = 2600;

      requestAnimationFrame(() => {
        if (finished) return;
        try {
          particles.resize();

          const zoomRect = zoomEl.getBoundingClientRect();
          const sqEls = {};
          cine.querySelectorAll('.b3-squares .cine-sq').forEach((el) => { sqEls[el.dataset.sq] = el; });
          const centerOf = (sq) => {
            const el = sqEls[sq];
            if (!el) return { x: zoomRect.width / 2, y: zoomRect.height / 2, size: zoomRect.width / 8 };
            const r = el.getBoundingClientRect();
            return {
              x: r.left - zoomRect.left + r.width / 2,
              y: r.top - zoomRect.top + r.height / 2,
              size: r.width,
            };
          };

          const actors = new Map();
          for (let sq = 0; sq < 128; sq++) {
            if (!E.valid(sq) || !board[sq]) continue;
            const center = centerOf(sq);
            const isAttacker = sq === move.from;
            const isDefender = sq === defenderSq;
            const actor = document.createElement('div');
            actor.className = 'b3-actor ' + colorOf(board[sq])
              + (isAttacker ? ' attacker' : isDefender ? ' defender' : '');
            actor.dataset.sq = sq;
            actor.style.left = center.x + 'px';
            actor.style.top = center.y + 'px';
            actor.style.width = center.size * 0.98 + 'px';
            actor.style.height = center.size * 0.98 + 'px';
            actor.innerHTML = actorMarkup(
              board[sq].toLowerCase(),
              isAttacker ? WEAPON[movedType] : isDefender ? WEAPON[defenderType] : null
            );
            actorsLayer.appendChild(actor);
            actors.set(sq, actor);
          }

          const attacker = actors.get(move.from) || null;
          const defender = defenderSq >= 0 ? actors.get(defenderSq) || null : null;
          const defenderStart = defender
            ? { x: centerOf(defenderSq).x, y: centerOf(defenderSq).y }
            : null;

          const clash = document.createElement('div');
          clash.className = 'b3-clash';
          actorsLayer.appendChild(clash);
          const shield = document.createElement('div');
          shield.className = 'b3-shield';
          actorsLayer.appendChild(shield);

          cine.classList.add('visible');

          // the defender is drawn out of its square for the face-off
          T(260, () => {
            if (!defender) return;
            const c = centerOf(stageRow * 16 + targetRC.col);
            defender.style.left = c.x + 'px';
            defender.style.top = c.y + 'px';
          });

          // the winning piece takes the square
          T(340, () => {
            if (!attacker) return;
            const c = centerOf(move.to);
            attacker.classList.add('hop');
            attacker.style.left = c.x + 'px';
            attacker.style.top = c.y + 'px';
          });
          T(1220, () => { if (attacker) attacker.classList.remove('hop'); });

          // camera dives onto the action
          T(1400, () => {
            const c = centerOf(move.to);
            zoomEl.style.transformOrigin = `${c.x}px ${c.y}px`;
            zoomEl.style.transform = 'scale(1.72)';
            const dim = cine.querySelector('.b3-dim');
            if (dim) {
              const dx = c.x / zoomRect.width * 100;
              const dy = c.y / zoomRect.height * 100;
              dim.style.background = `radial-gradient(circle at ${dx}% ${dy}%, rgba(5,6,8,0) 0%, rgba(5,6,8,0) 16%, rgba(5,6,8,0.62) 42%, rgba(5,6,8,0.86) 100%)`;
            }
            cine.classList.add('duel');
          });

          // face-off geometry, then the fight
          T(FIGHT_START - 60, () => {
            const a = attacker ? attacker.getBoundingClientRect() : null;
            const d = defender ? defender.getBoundingClientRect() : null;
            let dx = 0;
            let dy = 34;
            if (a && d) {
              dx = (d.left + d.width / 2) - (a.left + a.width / 2);
              dy = (d.top + d.height / 2) - (a.top + a.height / 2);
            }
            const len = Math.hypot(dx, dy) || 1;
            const set = (el, sign, k) => {
              if (!el) return;
              el.style.setProperty('--lx', (dx / len * 30 * sign * k).toFixed(1) + 'px');
              el.style.setProperty('--ly', (dy / len * 30 * sign * k).toFixed(1) + 'px');
            };
            set(attacker, 1, 1);
            set(defender, 1, -0.9);
            if (defender) {
              const dr = defender.getBoundingClientRect();
              const cr = canvas.getBoundingClientRect();
              const mx = (dr.left + dr.width / 2 + (a ? a.left + a.width / 2 : dr.left)) / 2 - cr.left;
              const my = (dr.top + dr.height / 2 + (a ? a.top + a.height / 2 : dr.top)) / 2 - cr.top;
              clash.style.left = mx + 'px';
              clash.style.top = my + 'px';
              shield.style.left = (a ? a.left + a.width / 2 - cr.left : mx) + 'px';
              shield.style.top = (a ? a.top + a.height / 2 - cr.top : my) + 'px';
            }
          });

          T(FIGHT_START, () => cine.classList.add('fight'));

          T(FIGHT_START + FIGHT_DUR * 0.22, () => {
            burstAt(defender, 'n', 1.1, 0.45);
            if (root.Sound) root.Sound.check();
          });
          T(FIGHT_START + FIGHT_DUR * 0.46, () => {
            burstAt(attacker, 'b', 0.8, 0.45);
          });
          T(FIGHT_START + FIGHT_DUR * 0.74, () => {
            burstAt(defender, capturedType || defenderType, 2.2, 0.45);
            if (root.Sound) root.Sound.capture(capturedType || defenderType);
          });

          T(FIGHT_START + FIGHT_DUR + 80, () => {
            if (defender) defender.remove();
            cine.classList.remove('fight');
            cine.classList.remove('duel');
            zoomEl.style.transform = 'scale(1)';
          });

          T(FIGHT_START + FIGHT_DUR + 1250, () => cine.classList.add('reveal'));
          T(7900, finish);
        } catch (err) {
          console.error('Cinematic failed', err);
          finish();
        }
      });
    });
  }

  /* -------------------------------------------- checkmate cinematic */

  const PISTOL = `<svg viewBox="0 0 100 100">
    <g stroke="#141210" stroke-width="3" stroke-linejoin="round">
      <rect x="16" y="34" width="58" height="16" rx="4" fill="#787d84"/>
      <rect x="66" y="38" width="16" height="8" rx="2" fill="#3d3b38"/>
      <path d="M46 50 l-8 26 h16 l6 -26 z" fill="#5a3d24"/>
      <path d="M50 54 q10 0 12 8" fill="none" stroke-width="3"/>
      <circle cx="34" cy="46" r="3" fill="#3d3b38"/>
    </g>
  </svg>`;

  function pickDefenderSq(E, beforeState, move) {
    if (move.capturedSq != null && move.capturedSq >= 0) return move.capturedSq;
    const after = E.clone(beforeState);
    const mm = E.findMove(after, move.from, move.to, move.promotion);
    if (mm) {
      E.makeMove(after, E.findMove(after, move.from, move.to, move.promotion));
      const reply = E.generateLegalMoves(after).find((r) => r.to === move.to && r.captured);
      if (reply) return reply.from;
    }
    const moverColor = colorOf(move.piece);
    let best = Infinity;
    let bestSq = -1;
    for (let sq = 0; sq < 128; sq++) {
      if (!E.valid(sq) || !beforeState.board[sq] || colorOf(beforeState.board[sq]) === moverColor) continue;
      const d = Math.abs((sq & 7) - (move.to & 7)) + Math.abs((sq >> 4) - (move.to >> 4));
      if (d < best) { best = d; bestSq = sq; }
    }
    return bestSq;
  }

  function playDuelCinematic(opts) {
    if (root.Cine3D && root.Cine3D.supported()) {
      return root.Cine3D.play(opts);
    }
    return playDuelCinematicCSS(opts);
  }

  function playDuelCinematicCSS(opts) {
    return new Promise((resolve) => {
      const E = root.ChessEngine;
      const { beforeState, afterState, move, san, orientation } = opts;
      const rootEl = document.getElementById('cinematicRoot');
      if (!rootEl) { resolve(); return; }

      const kind = opts.kind === 'brilliant' ? 'brilliant' : 'mate';
      const orientationFinal = orientation || 'w';
      const board = beforeState.board;
      const loserColor = afterState ? afterState.turn : other(colorOf(move.piece));
      const winnerColor = other(loserColor);
      const victimSq = kind === 'mate' && afterState
        ? afterState.kings[loserColor]
        : pickDefenderSq(E, beforeState, move);
      const title = kind === 'mate' ? 'CHECKMATE' : 'BRILLIANT';
      const kicker = kind === 'mate' ? 'The final move' : 'A moment of genius';
      const sub = opts.sub || (kind === 'mate'
        ? `${winnerColor === 'w' ? 'White' : 'Black'} wins · ${san}`
        : `${san} · brilliant sacrifice`);
      const movedType = move.piece.toLowerCase();

      const squares = [];
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const sq = orientationFinal === 'w' ? (7 - row) * 16 + col : row * 16 + (7 - col);
          const light = ((sq & 7) + (sq >> 4)) % 2 === 0;
          squares.push(`<div class="cine-sq ${light ? 'light' : 'dark'}" data-sq="${sq}"></div>`);
        }
      }

      const cine = document.createElement('div');
      cine.className = 'cinematic cine-mate' + (kind === 'brilliant' ? ' cine-brilliant' : '');
      cine.setAttribute('role', 'dialog');
      cine.setAttribute('aria-label', kind === 'mate' ? 'Checkmate cinematic' : 'Brilliant move cinematic');
      cine.innerHTML = `
        <div class="cine-grain"></div>
        <div class="cine-bar top"></div>
        <div class="cine-bar bottom"></div>
        <div class="cine-inner mate-inner">
          <div class="cine-stage mate-stage">
            <div class="b3-zoom mate-zoom">
              <div class="b3-board mate-board">
                <div class="b3-squares">${squares.join('')}</div>
              </div>
              <div class="b3-actors mate-actors"></div>
            </div>
            <div class="b3-dim mate-dim"></div>
            <div class="mate-grade"></div>
            <div class="mate-hitflash"></div>
            <canvas class="cine-canvas"></canvas>
            <div class="mate-hud">
              <div class="hud-side hud-hero">
                <span class="hud-name">${PIECE_NAME[movedType]}</span>
                <div class="hud-bar"><i></i></div>
              </div>
              <div class="hud-vs">VS</div>
              <div class="hud-side hud-victim">
                <div class="hud-bar"><i></i></div>
                <span class="hud-name">${victimSq >= 0 && board[victimSq] ? PIECE_NAME[board[victimSq].toLowerCase()] : 'King'}</span>
              </div>
            </div>
            <div class="mate-title-wrap">
              <div class="mate-kicker">${kicker}</div>
              <h2 class="mate-title">${title}</h2>
              <div class="mate-sub">${sub}</div>
            </div>
          </div>
        </div>
        <div class="cine-skip">Click to continue</div>
      `;

      rootEl.appendChild(cine);
      const zoomEl = cine.querySelector('.mate-zoom');
      const actorsLayer = cine.querySelector('.mate-actors');
      const canvas = cine.querySelector('.cine-canvas');
      const particles = createParticles(canvas);

      const timers = [];
      let finished = false;
      let watchdog = null;
      const T = (delay, fn) => timers.push(setTimeout(() => {
        if (finished) return;
        try { fn(); } catch (err) { console.error('Cinematic step failed', err); finish(); }
      }, delay));
      const finish = () => {
        if (finished) return;
        finished = true;
        if (watchdog) clearTimeout(watchdog);
        timers.forEach(clearTimeout);
        cine.classList.remove('visible');
        cine.removeEventListener('click', finish);
        document.removeEventListener('keydown', onKey);
        setTimeout(() => {
          cine.remove();
          particles.clear();
          resolve();
        }, 600);
      };
      const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(); };
      cine.addEventListener('click', finish);
      document.addEventListener('keydown', onKey);
      watchdog = setTimeout(finish, 16000);

      requestAnimationFrame(() => {
        if (finished) return;
        try {
          particles.resize();
          cine.classList.add('visible');

          const zoomRect = zoomEl.getBoundingClientRect();
          const sqEls = {};
          cine.querySelectorAll('.b3-squares .cine-sq').forEach((el) => { sqEls[el.dataset.sq] = el; });
          const centers = {};
          for (const key of Object.keys(sqEls)) {
            const r = sqEls[key].getBoundingClientRect();
            centers[key] = {
              x: r.left - zoomRect.left + r.width / 2,
              y: r.top - zoomRect.top + r.height / 2,
              size: r.width,
            };
          }

          const actors = {};
          for (let sq = 0; sq < 128; sq++) {
            if (!E.valid(sq) || !board[sq]) continue;
            const c = centers[sq];
            if (!c) continue;
            const isHero = sq === move.from;
            const isVictim = sq === victimSq;
            const isCaptured = move.capturedSq != null && move.capturedSq >= 0 && sq === move.capturedSq;
            const dist = Math.abs((sq & 7) - (move.to & 7)) + Math.abs((sq >> 4) - (move.to >> 4));
            const actor = document.createElement('div');
            actor.className = 'b3-actor ' + colorOf(board[sq])
              + (isHero ? ' mate-hero' : isVictim ? ' mate-victim' : isCaptured ? ' mate-captured' : '')
              + (dist > 2 ? ' far' : '');
            actor.dataset.sq = sq;
            actor.style.left = c.x + 'px';
            actor.style.top = c.y + 'px';
            actor.style.width = c.size + 'px';
            actor.style.height = c.size + 'px';
            actor.innerHTML = actorMarkup(board[sq].toLowerCase(), isHero ? WEAPON[movedType] : null);
            actorsLayer.appendChild(actor);
            actors[sq] = actor;
          }

          const hero = actors[move.from];
          const victim = actors[victimSq];
          const captured = move.capturedSq != null ? actors[move.capturedSq] : null;
          const rookFrom = move.castle ? actors[move.rookFrom] : null;

          if (victim) {
            const gun = document.createElement('div');
            gun.className = 'mate-gun';
            if (centers[move.to] && centers[victimSq] && centers[move.to].x < centers[victimSq].x) gun.classList.add('left');
            gun.innerHTML = PISTOL;
            victim.querySelector('.actor-body').appendChild(gun);
          }

          const cameraAtPoint = (p, scale, rotDeg) => {
            if (!p) return;
            const rot = ((rotDeg || 0) * Math.PI) / 180;
            const cos = Math.cos(rot);
            const sin = Math.sin(rot);
            const rx = p.x * cos - p.y * sin;
            const ry = p.x * sin + p.y * cos;
            const cx = zoomRect.width / 2;
            const cy = zoomRect.height / 2;
            zoomEl.style.transform =
              `translate(${(cx - rx * scale).toFixed(1)}px, ${(cy - ry * scale).toFixed(1)}px) ` +
              `scale(${scale}) rotate(${rotDeg || 0}deg)`;
          };
          const cameraAtSq = (sq, scale, rot) => cameraAtPoint(centers[sq], scale, rot);
          const midPoint = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

          const fireShot = () => {
            if (!victim || !hero) return;
            const cr = canvas.getBoundingClientRect();
            const vr = victim.getBoundingClientRect();
            const hr = hero.getBoundingClientRect();
            const vx = vr.left - cr.left + vr.width / 2;
            const vy = vr.top - cr.top + vr.height * 0.38;
            const hx = hr.left - cr.left + hr.width / 2;
            const hy = hr.top - cr.top + hr.height * 0.38;
            const ang = Math.atan2(hy - vy, hx - vx);
            const dist = Math.hypot(hx - vx, hy - vy);
            const mx = vx + Math.cos(ang) * vr.width * 0.36;
            const my = vy + Math.sin(ang) * vr.height * 0.14;
            const stageEl = canvas.parentElement;

            const flash = document.createElement('div');
            flash.className = 'mate-muzzle';
            flash.style.left = mx + 'px';
            flash.style.top = my + 'px';
            stageEl.appendChild(flash);

            const tracer = document.createElement('div');
            tracer.className = 'mate-tracer';
            tracer.style.left = mx + 'px';
            tracer.style.top = my + 'px';
            tracer.style.width = dist + 'px';
            tracer.style.transform = `rotate(${ang}rad)`;
            stageEl.appendChild(tracer);

            const shield = document.createElement('div');
            shield.className = 'mate-shield';
            shield.style.left = hx + 'px';
            shield.style.top = hy + 'px';
            stageEl.appendChild(shield);

            setTimeout(() => { flash.remove(); tracer.remove(); shield.remove(); }, 1200);
            if (root.Sound) root.Sound.gunshot();
          };

          T(500, () => cameraAtSq(move.from, 1.42, -1));
          T(1100, () => {
            if (!hero) return;
            const c = centers[move.to];
            hero.style.left = c.x + 'px';
            hero.style.top = c.y + 'px';
            if (rookFrom) {
              const rc = centers[move.rookTo];
              rookFrom.style.left = rc.x + 'px';
              rookFrom.style.top = rc.y + 'px';
            }
          });
          T(1150, () => cameraAtSq(move.to, 1.62, 0.8));
          T(3450, () => {
            if (hero) hero.classList.add('landed');
            if (captured) captured.classList.add('fade');
            burstAtBase(hero, 'p', 0.7);
          });
          T(3750, () => {
            if (!victim) return;
            cameraAtPoint(midPoint(centers[move.to], centers[victimSq], 0.42), 1.8, 1.6);
          });
          const burstAt = (el, type, scale) => {
            if (!el) return;
            const cRect = canvas.getBoundingClientRect();
            const r = el.getBoundingClientRect();
            particles.spawn(r.left - cRect.left + r.width / 2, r.top - cRect.top + r.height * 0.4, type, scale);
          };
          const burstAtBase = (el, type, scale) => {
            if (!el) return;
            const cRect = canvas.getBoundingClientRect();
            const r = el.getBoundingClientRect();
            particles.spawn(r.left - cRect.left + r.width / 2, r.top - cRect.top + r.height * 0.92, type, scale);
          };
          const shake = (big) => {
            const stage = cine.querySelector('.mate-stage');
            stage.classList.remove('shake', 'shake-big');
            void stage.offsetWidth;
            stage.classList.add(big ? 'shake-big' : 'shake');
            setTimeout(() => stage.classList.remove('shake', 'shake-big'), 500);
          };

          T(4250, () => { if (victim) victim.classList.add('react'); });
          T(4550, () => { if (victim) victim.classList.add('gun'); });

          const FIGHT_AT = 4700;
          const FIGHT_LEN = 3200;
          T(FIGHT_AT, () => cine.classList.add('fight'));
          T(FIGHT_AT + FIGHT_LEN * 0.14, () => { burstAt(victim, 'n', 1.15); shake(false); });
          T(FIGHT_AT + FIGHT_LEN * 0.26, fireShot);
          T(FIGHT_AT + FIGHT_LEN * 0.56, () => { burstAt(victim, 'n', 1.45); burstAtBase(hero, 'p', 0.9); shake(false); });
          T(FIGHT_AT + FIGHT_LEN * 0.72, fireShot);
          T(FIGHT_AT + FIGHT_LEN * 0.88, () => {
            burstAt(victim, movedType, 2.2);
            shake(true);
            if (root.Sound) root.Sound.capture(movedType);
          });
          T(FIGHT_AT + FIGHT_LEN + 250, () => cameraAtSq(move.to, 1.02, 0));
          T(FIGHT_AT + FIGHT_LEN + 1500, () => cine.classList.add('reveal'));
          T(FIGHT_AT + FIGHT_LEN + 4400, finish);
        } catch (err) {
          console.error('Cinematic failed', err);
          finish();
        }
      });
    });
  }

  root.FX = { init, capture, playCinematic, playDuelCinematic, createParticles };
})(typeof globalThis !== 'undefined' ? globalThis : this);
