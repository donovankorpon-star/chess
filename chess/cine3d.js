/*
 * GAMBIT · Cine3D
 * A real WebGL (Three.js) cinematic for brilliant moves and checkmates.
 * Everything is generated procedurally: chessmen from lathe profiles,
 * wood grain and marble from canvas, studio reflections from a gradient
 * environment, bloom and grade in a hand-written post pipeline.
 */
(function (root) {
  'use strict';

  const PIECE_NAME = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');

  function supported() {
    if (!root.THREE) return false;
    try {
      const c = document.createElement('canvas');
      return !!(root.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------ helpers */

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function key(t, frames) {
    if (t <= frames[0][0]) return frames[0][1];
    for (let i = 1; i < frames.length; i++) {
      if (t <= frames[i][0]) {
        const [t0, v0] = frames[i - 1];
        const [t1, v1] = frames[i];
        return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
      }
    }
    return frames[frames.length - 1][1];
  }

  function cssVar(name, fallback) {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function theme3d() {
    return {
      light: cssVar('--sq-light', '#eeeed2'),
      dark: cssVar('--sq-dark', '#769656'),
      bg: cssVar('--cine-bg', '#070608'),
      accent: cssVar('--green', '#81b64c'),
      gold: cssVar('--gold', '#c9a86a'),
    };
  }

  /* -------------------------------------------------- procedural textures */

  function canvas2d(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return { c, ctx: c.getContext('2d') };
  }

  function paintGrain(ctx, size, dark, light, density, alphaScale) {
    const scale = alphaScale == null ? 1 : alphaScale;
    for (let i = 0; i < density; i++) {
      const y = Math.random() * size;
      const amp = 1 + Math.random() * 7;
      const phase = Math.random() * 10;
      const alpha = (0.02 + Math.random() * 0.06) * scale;
      ctx.strokeStyle = Math.random() < 0.5 ? dark : light;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 0.6 + Math.random() * 2.4;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 6) {
        const yy = y + Math.sin(x * 0.006 + phase) * amp + Math.sin(x * 0.023 + phase * 3) * amp * 0.35;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 8 + Math.random() * 20;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(40,20,5,0.22)');
      g.addColorStop(0.55, 'rgba(60,32,10,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function makeBoardTexture(theme) {
    const size = 2048;
    const { c, ctx } = canvas2d(size);
    const frame = size * 0.045;
    const inner = size - frame * 2;
    const sq = inner / 8;

    // walnut frame base
    ctx.fillStyle = '#3a2312';
    ctx.fillRect(0, 0, size, size);

    // themed playing surface
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        ctx.fillStyle = (r + f) % 2 === 0 ? theme.light : theme.dark;
        ctx.fillRect(frame + f * sq, frame + r * sq, sq, sq);
      }
    }

    // continuous wood grain across the whole board
    paintGrain(ctx, size, 'rgba(28, 14, 4, 1)', 'rgba(255, 240, 208, 1)', 520, 0.8);

    // square seams + angled sheen
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        ctx.strokeStyle = 'rgba(20, 10, 3, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(frame + f * sq, frame + r * sq, sq, sq);
        const g = ctx.createLinearGradient(frame + f * sq, frame + r * sq, frame + (f + 1) * sq, frame + (r + 1) * sq);
        g.addColorStop(0, 'rgba(255,255,255,0.06)');
        g.addColorStop(0.5, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.08)');
        ctx.fillStyle = g;
        ctx.fillRect(frame + f * sq, frame + r * sq, sq, sq);
      }
    }

    // brass inlay
    ctx.strokeStyle = 'rgba(201,168,106,0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(frame - 6, frame - 6, inner + 12, inner + 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(frame - 12, frame - 12, inner + 24, inner + 24);

    // vignette
    const v = ctx.createRadialGradient(size / 2, size / 2, size * 0.25, size / 2, size / 2, size * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    return tex;
  }

  function makeEnvTexture() {
    const { c, ctx } = canvas2d(512);
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#1a2230');
    g.addColorStop(0.45, '#3b3428');
    g.addColorStop(0.62, '#6b5537');
    g.addColorStop(0.8, '#241a12');
    g.addColorStop(1, '#0a0806');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    // warm studio strip
    const warm = ctx.createRadialGradient(190, 240, 4, 190, 240, 150);
    warm.addColorStop(0, 'rgba(255, 226, 176, 0.95)');
    warm.addColorStop(0.4, 'rgba(255, 190, 120, 0.35)');
    warm.addColorStop(1, 'rgba(255, 170, 90, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, 512, 512);
    // cool rim
    const cool = ctx.createRadialGradient(370, 210, 4, 370, 210, 130);
    cool.addColorStop(0, 'rgba(150, 190, 255, 0.7)');
    cool.addColorStop(0.5, 'rgba(90, 130, 220, 0.22)');
    cool.addColorStop(1, 'rgba(60, 90, 180, 0)');
    ctx.fillStyle = cool;
    ctx.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  /* ------------------------------------------------------------- chessmen */

  const PROFILES = {
    p: [
      [0.00, 0.00], [0.32, 0.00], [0.32, 0.045], [0.28, 0.07], [0.22, 0.09],
      [0.20, 0.13], [0.13, 0.16], [0.115, 0.30], [0.135, 0.36], [0.16, 0.40],
      [0.155, 0.44], [0.12, 0.47], [0.10, 0.52], [0.13, 0.57], [0.165, 0.60],
      [0.165, 0.64], [0.13, 0.67], [0.115, 0.72], [0.15, 0.78], [0.16, 0.84],
      [0.145, 0.89], [0.11, 0.925], [0.06, 0.945], [0.00, 0.95],
    ],
    r: [
      [0.00, 0.00], [0.34, 0.00], [0.34, 0.05], [0.29, 0.08], [0.24, 0.10],
      [0.22, 0.15], [0.18, 0.18], [0.175, 0.52], [0.21, 0.56], [0.225, 0.62],
      [0.225, 0.66], [0.245, 0.70], [0.265, 0.76], [0.265, 0.84], [0.20, 0.84],
      [0.20, 0.90], [0.10, 0.90], [0.10, 0.86], [0.00, 0.86],
    ],
    b: [
      [0.00, 0.00], [0.33, 0.00], [0.33, 0.05], [0.28, 0.08], [0.23, 0.10],
      [0.21, 0.15], [0.17, 0.18], [0.16, 0.45], [0.20, 0.50], [0.21, 0.55],
      [0.19, 0.58], [0.15, 0.61], [0.14, 0.68], [0.17, 0.74], [0.19, 0.80],
      [0.18, 0.88], [0.15, 0.95], [0.11, 1.02], [0.07, 1.08], [0.03, 1.12],
      [0.00, 1.13],
    ],
    n: [
      [0.00, 0.00], [0.33, 0.00], [0.33, 0.05], [0.28, 0.08], [0.23, 0.10],
      [0.21, 0.15], [0.17, 0.18], [0.16, 0.30], [0.18, 0.36], [0.20, 0.40],
      [0.17, 0.44], [0.00, 0.44],
    ],
    q: [
      [0.00, 0.00], [0.37, 0.00], [0.37, 0.055], [0.31, 0.09], [0.25, 0.11],
      [0.23, 0.16], [0.18, 0.19], [0.16, 0.50], [0.20, 0.55], [0.22, 0.60],
      [0.19, 0.63], [0.15, 0.66], [0.14, 0.75], [0.17, 0.82], [0.20, 0.90],
      [0.22, 0.98], [0.20, 1.04], [0.16, 1.08], [0.20, 1.12], [0.24, 1.18],
      [0.22, 1.24], [0.17, 1.28], [0.12, 1.32], [0.08, 1.36], [0.04, 1.39],
      [0.00, 1.40],
    ],
    k: [
      [0.00, 0.00], [0.37, 0.00], [0.37, 0.055], [0.31, 0.09], [0.25, 0.11],
      [0.23, 0.16], [0.19, 0.19], [0.17, 0.52], [0.21, 0.57], [0.23, 0.62],
      [0.20, 0.65], [0.16, 0.68], [0.15, 0.78], [0.18, 0.85], [0.21, 0.93],
      [0.23, 1.01], [0.21, 1.07], [0.17, 1.11], [0.21, 1.15], [0.25, 1.21],
      [0.23, 1.27], [0.18, 1.31], [0.13, 1.35], [0.09, 1.38], [0.05, 1.40],
      [0.00, 1.41],
    ],
  };

  function lathe(profile, mat, segments) {
    const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0006, r), y));
    const geo = new THREE.LatheGeometry(pts, segments || 48);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function box(w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function sphere(r, mat, x, y, z, seg) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 20, seg || 16), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function buildKnightHead(mat) {
    const s = new THREE.Shape();
    // profile in x (forward) / y (up), facing -x
    s.moveTo(0.02, 0);
    s.bezierCurveTo(-0.16, 0.02, -0.26, 0.12, -0.28, 0.24);
    s.bezierCurveTo(-0.30, 0.34, -0.22, 0.40, -0.15, 0.42);
    s.bezierCurveTo(-0.12, 0.50, -0.15, 0.58, -0.10, 0.62);
    s.lineTo(-0.02, 0.56);
    s.lineTo(0.05, 0.66);
    s.bezierCurveTo(0.10, 0.60, 0.10, 0.52, 0.07, 0.44);
    s.bezierCurveTo(0.14, 0.36, 0.16, 0.22, 0.12, 0.08);
    s.bezierCurveTo(0.10, 0.02, 0.06, 0, 0.02, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, steps: 1 });
    geo.translate(0, 0, -0.1);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function buildPiece(type, mats, facing) {
    const g = new THREE.Group();
    const mat = mats.piece;
    g.add(lathe(PROFILES[type], mat));

    if (type === 'r') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const m = box(0.12, 0.14, 0.1, mat, Math.cos(a) * 0.225, 0.9, Math.sin(a) * 0.225);
        m.rotation.y = -a;
        g.add(m);
      }
      g.add(lathe([[0.0, 0.9], [0.17, 0.9], [0.17, 0.93], [0.0, 0.93]], mat));
    }
    if (type === 'b') {
      g.add(sphere(0.055, mat, 0, 1.16, 0, 18));
      const slit = box(0.035, 0.22, 0.12, mats.detail, 0, 0.98, 0.13);
      slit.rotation.x = -0.25;
      g.add(slit);
    }
    if (type === 'q') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        g.add(sphere(0.045, mats.brass, Math.cos(a) * 0.17, 1.3, Math.sin(a) * 0.17, 12));
      }
      g.add(sphere(0.06, mats.brass, 0, 1.43, 0, 16));
    }
    if (type === 'k') {
      g.add(box(0.07, 0.24, 0.07, mats.brass, 0, 1.5, 0));
      g.add(box(0.2, 0.07, 0.07, mats.brass, 0, 1.55, 0));
      g.add(sphere(0.035, mats.brass, 0, 1.63, 0, 12));
    }
    if (type === 'n') {
      const head = buildKnightHead(mat);
      head.position.set(0, 0.4, 0);
      head.scale.setScalar(1.15);
      const wrap = new THREE.Group();
      wrap.add(head);
      wrap.rotation.y = facing === 'b' ? 0 : Math.PI;
      g.add(wrap);
      // eye
      const eye = sphere(0.022, mats.detail, -0.12, 0.4 + 0.5, 0.11, 10);
      eye.rotation.y = facing === 'b' ? 0 : Math.PI;
      g.add(eye);
    }
    return g;
  }

  /* --------------------------------------------------------------- weapons */

  function buildWeapon(key, mats) {
    const g = new THREE.Group();
    const steel = mats.steel;
    const wood = mats.wood;
    const brass = mats.brass;
    if (key === 'sword' || key === 'greatsword') {
      const big = key === 'greatsword';
      const blade = box(big ? 0.1 : 0.07, big ? 1.15 : 0.9, 0.025, steel, 0, big ? 0.62 : 0.52, 0);
      const guard = box(big ? 0.4 : 0.3, 0.055, 0.06, brass, 0, big ? 0.1 : 0.08, 0);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, big ? 0.24 : 0.18, 10), wood);
      grip.position.y = big ? -0.04 : -0.03;
      g.add(blade, guard, grip);
      g.add(sphere(0.045, brass, 0, big ? -0.19 : -0.15, 0, 10));
    } else if (key === 'blades') {
      for (const side of [-1, 1]) {
        const sub = buildWeapon('sword', mats);
        sub.scale.setScalar(0.82);
        sub.rotation.z = side * 0.55;
        sub.position.x = side * 0.1;
        g.add(sub);
      }
    } else if (key === 'cannon') {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.5, 16), steel);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(0.18, 0.08, 0);
      const stock = box(0.16, 0.2, 0.09, wood, -0.16, -0.02, 0);
      stock.rotation.z = 0.3;
      g.add(barrel, stock, sphere(0.07, brass, -0.02, 0.02, 0, 12));
    } else if (key === 'hammer') {
      g.add(box(0.07, 0.9, 0.07, wood, 0, 0.32, 0));
      g.add(box(0.36, 0.2, 0.18, steel, 0, 0.76, 0));
      g.add(box(0.08, 0.24, 0.22, brass, -0.2, 0.76, 0));
      g.add(box(0.08, 0.24, 0.22, brass, 0.2, 0.76, 0));
    } else if (key === 'staff') {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.25, 10), wood);
      rod.position.y = 0.45;
      g.add(rod);
      const orb = sphere(0.12, new THREE.MeshStandardMaterial({ color: 0xb7a6ff, roughness: 0.15, metalness: 0.1, emissive: 0x4a3a99, emissiveIntensity: 0.8 }), 0, 1.12, 0, 18);
      g.add(orb);
    } else if (key === 'fists') {
      for (const side of [-1, 1]) {
        const glove = sphere(0.13, new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.75 }), side * 0.14, 0.14, 0.06, 16);
        glove.scale.set(1, 0.9, 0.85);
        g.add(glove);
        g.add(box(0.06, 0.06, 0.06, brass, side * 0.14, 0.24, 0.12));
      }
    } else {
      g.add(box(0.06, 0.8, 0.02, steel, 0, 0.4, 0));
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  function buildPistol(mats) {
    const g = new THREE.Group();
    g.add(box(0.34, 0.09, 0.09, mats.steel, 0, 0.12, 0));
    const grip = box(0.1, 0.2, 0.1, mats.wood, -0.1, -0.02, 0);
    grip.rotation.z = 0.25;
    g.add(grip);
    g.add(box(0.05, 0.05, 0.05, mats.brass, 0.16, 0.16, 0));
    return g;
  }

  /* ------------------------------------------------------------ particles */

  function makeSparks(scene, count) {
    const N = count || 320;
    const positions = new Float32Array(N * 3);
    const colors = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    const data = [];
    for (let i = 0; i < N; i++) data.push({ life: 0, max: 0, vx: 0, vy: 0, vz: 0, g: 0 });
    let cursor = 0;

    const PALETTE = {
      n: [[1.0, 0.62, 0.22], [1.0, 0.8, 0.4], [1.0, 0.45, 0.12]],
      q: [[1.0, 0.84, 0.45], [1.0, 0.66, 0.22], [1.0, 0.95, 0.7]],
      b: [[0.75, 0.68, 1.0], [1.0, 1.0, 1.0], [0.55, 0.45, 1.0]],
      r: [[0.8, 0.76, 0.7], [0.6, 0.56, 0.5], [0.95, 0.92, 0.86]],
      p: [[0.85, 0.7, 0.5], [0.65, 0.5, 0.32], [0.95, 0.86, 0.7]],
      k: [[1.0, 0.5, 0.4], [1.0, 0.8, 0.35], [1.0, 1.0, 1.0]],
      dust: [[0.55, 0.42, 0.3], [0.4, 0.3, 0.2], [0.7, 0.58, 0.42]],
      muzzle: [[1.0, 0.9, 0.55], [1.0, 0.7, 0.25], [1.0, 1.0, 0.85]],
    };

    function spawn(pos, type, amount, power) {
      const pal = PALETTE[type] || PALETTE.n;
      for (let i = 0; i < amount; i++) {
        const idx = cursor;
        cursor = (cursor + 1) % N;
        const d = data[idx];
        const a = Math.random() * Math.PI * 2;
        const b = Math.random() * Math.PI;
        const sp = (0.6 + Math.random() * 1.6) * (power || 1);
        d.vx = Math.cos(a) * Math.sin(b) * sp;
        d.vz = Math.sin(a) * Math.sin(b) * sp;
        d.vy = Math.cos(b) * sp * 0.7 + 0.6 * (power || 1);
        d.g = type === 'dust' ? 0.35 : 1.6;
        d.life = 0;
        d.max = 0.45 + Math.random() * 0.65;
        const col = pal[(Math.random() * pal.length) | 0];
        positions[idx * 3] = pos.x;
        positions[idx * 3 + 1] = pos.y;
        positions[idx * 3 + 2] = pos.z;
        colors[idx * 3] = col[0];
        colors[idx * 3 + 1] = col[1];
        colors[idx * 3 + 2] = col[2];
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }

    function update(dt) {
      let any = false;
      for (let i = 0; i < N; i++) {
        const d = data[i];
        if (!d.max || d.life >= d.max) continue;
        any = true;
        d.life += dt;
        d.vy -= d.g * dt;
        positions[i * 3] += d.vx * dt;
        positions[i * 3 + 1] += d.vy * dt;
        positions[i * 3 + 2] += d.vz * dt;
        d.vx *= 0.985;
        d.vz *= 0.985;
        const k = Math.max(0, 1 - d.life / d.max);
        colors[i * 3] *= 0.985;
        colors[i * 3 + 1] *= 0.985;
        colors[i * 3 + 2] *= 0.985;
        if (k <= 0) {
          positions[i * 3 + 1] = -100;
          d.max = 0;
        }
      }
      if (any) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      }
    }

    return { spawn, update };
  }

  /* ---------------------------------------------------------- post shaders */

  const VERT = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const BRIGHT = `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float f = smoothstep(0.85, 1.8, l);
      gl_FragColor = vec4(c * f, 1.0);
    }
  `;

  const BLUR = `
    uniform sampler2D tDiffuse;
    uniform vec2 dir;
    varying vec2 vUv;
    void main() {
      vec3 sum = vec3(0.0);
      float w[9];
      w[0] = 0.055; w[1] = 0.09; w[2] = 0.12; w[3] = 0.14; w[4] = 0.19;
      w[5] = 0.14; w[6] = 0.12; w[7] = 0.09; w[8] = 0.055;
      for (int i = 0; i < 9; i++) {
        float o = float(i - 4) * 1.6;
        sum += texture2D(tDiffuse, vUv + dir * o).rgb * w[i];
      }
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  const COMPOSITE = `
    uniform sampler2D tScene;
    uniform sampler2D tBloom;
    uniform float time;
    uniform float bloomStrength;
    uniform float reveal;
    varying vec2 vUv;

    vec3 aces(vec3 x) {
      float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float r2 = dot(centered, centered);

      // cheap chromatic aberration at the edges
      float ca = 0.0006 * r2;
      vec3 base;
      base.r = texture2D(tScene, uv + centered * ca).r;
      base.g = texture2D(tScene, uv).g;
      base.b = texture2D(tScene, uv - centered * ca).b;

      vec3 bloom = texture2D(tBloom, uv).rgb;
      vec3 col = base + bloom * bloomStrength;
      col = aces(col * 1.12);

      // warm highlight / cool shadow grade
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col * vec3(0.92, 0.97, 1.06), col * vec3(1.07, 1.0, 0.92), smoothstep(0.2, 0.85, lum));

      // vignette
      float vig = smoothstep(0.75, 0.18, sqrt(r2));
      col *= mix(0.35, 1.0, vig);

      // film grain
      float g = hash(uv * 900.0 + time * 3.0) - 0.5;
      col += g * 0.02;

      // letterbox fade
      col *= reveal;
      gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
    }
  `;

  /* ---------------------------------------------------------------- scene */

  function buildEnvironment(renderer, scene) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const tex = makeEnvTexture();
    const env = pmrem.fromEquirectangular(tex).texture;
    scene.environment = env;
    tex.dispose();
    pmrem.dispose();
    return env;
  }

  function setupLights(scene, focus, theme) {
    const gold = new THREE.Color(theme.gold);
    const accent = new THREE.Color(theme.accent);
    scene.add(new THREE.HemisphereLight(new THREE.Color(0x6a7392).lerp(accent, 0.2), 0x1a1008, 0.6));

    const key = new THREE.SpotLight(new THREE.Color(0xffe2b8).lerp(gold, 0.35), 3.6, 40, 0.55, 0.75, 1.2);
    key.position.set(focus.x + 3.5, 7.5, focus.z + 4.5);
    key.target.position.copy(focus);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    scene.add(key, key.target);

    const rim = new THREE.SpotLight(new THREE.Color(0xffb070).lerp(accent, 0.4), 2.2, 30, 0.7, 0.9, 1.4);
    rim.position.set(focus.x - 4.5, 4.0, focus.z - 5.0);
    rim.target.position.copy(focus);
    scene.add(rim, rim.target);

    const cool = new THREE.PointLight(new THREE.Color(0x6f9bff).lerp(accent, 0.25), 0.8, 18, 1.6);
    cool.position.set(focus.x - 4.5, 2.2, focus.z + 3.0);
    scene.add(cool);

    const practical = new THREE.PointLight(new THREE.Color(0xffcf9a).lerp(gold, 0.3), 0.8, 10, 1.8);
    practical.position.set(focus.x + 2.0, 1.8, focus.z + 2.5);
    scene.add(practical);
    return { key, rim, practical };
  }

  function makeBoard(scene, mats) {
    const group = new THREE.Group();
    const top = new THREE.MeshStandardMaterial({ map: mats.boardTex, roughness: 0.45, metalness: 0.02, envMapIntensity: 0.7 });
    const edge = new THREE.MeshStandardMaterial({ color: 0x3a2312, roughness: 0.5, metalness: 0.05 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.4, 8.8), [edge, edge, top, edge, edge, edge]);
    slab.position.y = -0.2;
    slab.receiveShadow = true;
    slab.castShadow = true;
    group.add(slab);

    // under-glow base
    const base = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 8.6), new THREE.MeshStandardMaterial({ color: 0x140c06, roughness: 0.7 }));
    base.position.y = -0.45;
    group.add(base);

    scene.add(group);
    return group;
  }

  function squareToWorld(sq, orientation) {
    const rank = sq >> 4;
    const file = sq & 7;
    let x = file - 3.5;
    let z = 3.5 - rank;
    if (orientation === 'b') { x = -x; z = -z; }
    return new THREE.Vector3(x, 0, z);
  }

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

  /* ----------------------------------------------------------------- play */

  function play(opts) {
    return new Promise((resolve) => {
      const E = root.ChessEngine;
      const { beforeState, move, san, orientation } = opts;
      const kind = opts.kind === 'brilliant' ? 'brilliant' : 'mate';
      const rootEl = document.getElementById('cinematicRoot');
      if (!rootEl || !root.THREE) { resolve(); return; }

      let afterState = opts.afterState ? E.fromFEN(E.toFEN(opts.afterState)) : E.clone(beforeState);
      if (!opts.afterState) {
        const mm = E.findMove(afterState, move.from, move.to, move.promotion);
        if (mm) E.makeMove(afterState, E.findMove(afterState, move.from, move.to, move.promotion));
      }

      const orientationFinal = orientation || 'w';
      const victimSq = kind === 'mate' ? afterState.kings[afterState.turn] : pickDefenderSq(E, beforeState, move);

      const cine = document.createElement('div');
      cine.className = 'cinematic cine-mate cine-webgl' + (kind === 'brilliant' ? ' cine-brilliant' : '');
      cine.setAttribute('role', 'dialog');
      cine.setAttribute('aria-label', kind === 'mate' ? 'Checkmate cinematic' : 'Brilliant move cinematic');
      cine.innerHTML = `
        <div class="cine-grain"></div>
        <div class="cine-bar top"></div>
        <div class="cine-bar bottom"></div>
        <div class="cine-inner mate-inner">
          <div class="cine-stage mate-stage wg-stage">
            <canvas class="wg-canvas"></canvas>
            <div class="mate-hud">
              <div class="hud-side hud-hero">
                <span class="hud-name">${PIECE_NAME[move.piece.toLowerCase()]}</span>
                <div class="hud-bar"><i></i></div>
              </div>
              <div class="hud-vs">VS</div>
              <div class="hud-side hud-victim">
                <div class="hud-bar"><i></i></div>
                <span class="hud-name">${victimSq >= 0 && beforeState.board[victimSq] ? PIECE_NAME[beforeState.board[victimSq].toLowerCase()] : 'King'}</span>
              </div>
            </div>
            <div class="mate-hitflash"></div>
            <div class="mate-title-wrap">
              <div class="mate-kicker">${kind === 'mate' ? 'The final move' : 'A moment of genius'}</div>
              <h2 class="mate-title">${kind === 'mate' ? 'CHECKMATE' : 'BRILLIANT'}</h2>
              <div class="mate-sub">${kind === 'mate'
                ? `${other(afterState.turn) === 'w' ? 'White' : 'Black'} wins · ${san}`
                : `${san} · brilliant sacrifice`}</div>
            </div>
          </div>
        </div>
        <div class="cine-skip">Click to continue</div>
      `;
      rootEl.appendChild(cine);

      const canvas = cine.querySelector('.wg-canvas');
      const stageEl = cine.querySelector('.wg-stage');
      const titleEl = cine.querySelector('.mate-title-wrap');

      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      } catch (err) {
        console.error('WebGL failed', err);
        cine.remove();
        resolve();
        return;
      }
      renderer.setPixelRatio(Math.min(2, Math.max(1.5, root.devicePixelRatio || 1)));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.LinearEncoding;
      renderer.toneMapping = THREE.NoToneMapping;

      const theme = theme3d();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(theme.bg);
      scene.fog = new THREE.FogExp2(theme.bg, 0.035);

      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);

      const env = buildEnvironment(renderer, scene);

      /* --- materials --- */
      const mats = {
        boardTex: null,
        ivory: new THREE.MeshPhysicalMaterial({ color: 0xf3ebd9, roughness: 0.3, metalness: 0.02, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.85 }),
        ebony: new THREE.MeshPhysicalMaterial({ color: 0x241c15, roughness: 0.27, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.24, envMapIntensity: 1.0 }),
        brass: new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.28, metalness: 0.92, envMapIntensity: 1.1 }),
        steel: new THREE.MeshStandardMaterial({ color: 0xd7dce4, roughness: 0.18, metalness: 0.98, envMapIntensity: 1.2 }),
        wood: new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.62, metalness: 0.02 }),
        detail: new THREE.MeshStandardMaterial({ color: 0x1a120b, roughness: 0.5 }),
      };
      mats.boardTex = makeBoardTexture(theme);

      makeBoard(scene, mats);

      const sparks = makeSparks(scene, 380);

      /* --- the position --- */
      const allPieces = [];
      const pieceMeshes = {};
      let heroEntry = null;
      let victimEntry = null;
      let capturedEntry = null;

      const board = beforeState.board;
      const heroPos = squareToWorld(move.from, orientationFinal);
      const targetPos = squareToWorld(move.to, orientationFinal);
      const focus = heroPos.clone().add(targetPos).multiplyScalar(0.5).setY(0.4);
      const lights = setupLights(scene, focus, theme);

      for (let sq = 0; sq < 128; sq++) {
        if (!E.valid(sq) || !board[sq]) continue;
        const piece = board[sq];
        const color = colorOf(piece);
        const type = piece.toLowerCase();
        const isHero = sq === move.from;
        const isVictim = sq === victimSq;
        const isCaptured = move.capturedSq != null && sq === move.capturedSq;

        const pivot = new THREE.Group();
        const rootG = new THREE.Group();
        rootG.position.copy(squareToWorld(sq, orientationFinal));
        rootG.add(pivot);

        const pieceMats = { piece: color === 'w' ? mats.ivory : mats.ebony, brass: mats.brass, detail: mats.detail };
        const model = buildPiece(type, pieceMats, color === 'w' ? 'w' : 'b');
        model.scale.setScalar(0.9);
        pivot.add(model);

        const entry = {
          sq, type, color, root: rootG, pivot, model,
          home: rootG.position.clone(),
          weapon: null, gun: null,
          bbox: null,
        };

        if (isHero) {
          const w = buildWeapon(WEAPON_FOR(type), mats);
          w.visible = false;
          w.position.set(0.22, 0.55, 0.18);
          pivot.add(w);
          entry.weapon = w;
          const hg = buildPistol(mats);
          hg.visible = false;
          pivot.add(hg);
          entry.gun = hg;
          heroEntry = entry;
        }
        if (isVictim) {
          const gun = buildPistol(mats);
          gun.visible = false;
          gun.position.set(0.26, 0.62, 0.16);
          pivot.add(gun);
          entry.gun = gun;
          if (!isHero) {
            const w = buildWeapon(WEAPON_FOR(type), mats);
            w.visible = false;
            w.position.set(0.22, 0.5, 0.16);
            pivot.add(w);
            entry.weapon = w;
          }
          victimEntry = entry;
        }
        if (isCaptured && !isVictim) capturedEntry = entry;

        scene.add(rootG);
        allPieces.push(entry);
        pieceMeshes[sq] = entry;
      }

      function WEAPON_FOR(type) {
        return { p: 'fists', n: 'sword', b: 'staff', r: 'cannon', q: 'blades', k: 'greatsword' }[type] || 'sword';
      }

      if (!heroEntry || !victimEntry) {
        cine.remove();
        renderer.dispose();
        resolve();
        return;
      }

      // give every piece a measured height
      for (const entry of allPieces) {
        const box = new THREE.Box3().setFromObject(entry.model);
        entry.height = box.max.y - box.min.y;
      }

      /* --- cinematic overlay timing --- */
      const T0 = performance.now();
      const FIGHT_AT = 4400;
      const FIGHT_LEN = 3200;
      const REVEAL_AT = 8600;
      const END_AT = 11400;

      const heroFrom = heroEntry.home.clone();
      const heroTo = targetPos.clone();
      const victimHome = victimEntry.home.clone();
      const victimFight = victimHome.clone();
      const heroFight = heroTo.clone();

      // stage the victim on a free square next to the hero for the face-off
      const victimDist = victimHome.distanceTo(heroTo);
      if (victimDist > 1.6 || victimDist < 0.1) {
        const rank = move.to >> 4;
        const file = move.to & 7;
        const vRank = victimSq >> 4;
        const vFile = victimSq & 7;
        let best = -1;
        let bestD = Infinity;
        for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nf = file + df;
          const nr = rank + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const nsq = nr * 16 + nf;
          if (beforeState.board[nsq] && nsq !== victimSq) continue;
          const d = Math.abs(nf - vFile) + Math.abs(nr - vRank);
          if (d < bestD) { bestD = d; best = nsq; }
        }
        if (best >= 0) victimFight.copy(squareToWorld(best, orientationFinal));
      }

      let done = false;
      let raf = null;
      let watchdog = null;
      const timers = [];
      const cleanupFns = [];

      root.__CINE3D__ = {
        heroEntry, victimEntry, victimFight, heroTo, camera, canvas,
        heroWeapon: WEAPON_FOR(move.piece.toLowerCase()),
        victimWeapon: victimSq >= 0 && board[victimSq] ? WEAPON_FOR(board[victimSq].toLowerCase()) : 'sword',
      };

      const finish = () => {
        if (done) return;
        done = true;
        delete root.__CINE3D__;
        if (raf) cancelAnimationFrame(raf);
        if (watchdog) clearTimeout(watchdog);
        timers.forEach(clearTimeout);
        cine.classList.remove('visible');
        cine.removeEventListener('click', finish);
        document.removeEventListener('keydown', onKey);
        setTimeout(() => {
          try {
            scene.traverse((o) => {
              if (o.isMesh || o.isPoints) {
                if (o.geometry) o.geometry.dispose();
                if (o.material) {
                  const ms = Array.isArray(o.material) ? o.material : [o.material];
                  ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
                }
              }
            });
            if (env) env.dispose();
            renderer.dispose();
          } catch (e) { /* ignore */ }
          cine.remove();
          resolve();
        }, 520);
      };
      const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(); };
      cine.addEventListener('click', finish);
      document.addEventListener('keydown', onKey);
      watchdog = setTimeout(finish, 22000);

      /* --- sizing / post pipeline --- */
      let W = 1, H = 1;
      let rtScene, rtA, rtB;
      let quadScene, quadCam, quad;
      const brightMat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: VERT, fragmentShader: BRIGHT, depthTest: false, depthWrite: false });
      const blurMat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: BLUR, depthTest: false, depthWrite: false });
      const compMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tBloom: { value: null },
          time: { value: 0 },
          bloomStrength: { value: 0.5 },
          reveal: { value: 0 },
        },
        vertexShader: VERT,
        fragmentShader: COMPOSITE,
        depthTest: false,
        depthWrite: false,
      });

      function setupSize() {
        const rect = stageEl.getBoundingClientRect();
        W = Math.max(2, Math.round(rect.width));
        H = Math.max(2, Math.round(rect.height));
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
        if (rtScene) { rtScene.dispose(); rtA.dispose(); rtB.dispose(); }
        const pr = renderer.getPixelRatio();
        const RW = Math.round(W * pr);
        const RH = Math.round(H * pr);
        const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.HalfFloatType };
        if (renderer.capabilities.isWebGL2) opts.samples = 4;
        rtScene = new THREE.WebGLRenderTarget(RW, RH, opts);
        rtA = new THREE.WebGLRenderTarget(Math.max(2, RW >> 1), Math.max(2, RH >> 1), opts);
        rtB = new THREE.WebGLRenderTarget(Math.max(2, RW >> 1), Math.max(2, RH >> 1), opts);
      }

      quadScene = new THREE.Scene();
      quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), brightMat);
      quad.frustumCulled = false;
      quadScene.add(quad);

      function pass(mat, target) {
        quad.material = mat;
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(quadScene, quadCam);
      }

      setupSize();
      const ro = root.ResizeObserver ? new ResizeObserver(() => { try { setupSize(); } catch (e) { /* ignore */ } }) : null;
      if (ro) ro.observe(stageEl);
      cleanupFns.push(() => { if (ro) ro.disconnect(); });

      /* --- animation state --- */
      const GLIDE_START = 900;
      const GLIDE_DUR = 2300;
      const GLIDE_END = GLIDE_START + GLIDE_DUR;
      const CHARGE_START = FIGHT_AT + FIGHT_LEN * 0.22;
      const CHARGE_END = FIGHT_AT + FIGHT_LEN * 0.4;

      let gunFlashT = 0;
      let tracer = null;
      const shieldRings = [];
      const debris = [];
      const blastLight = new THREE.PointLight(0xffd9a0, 0, 9, 2);
      scene.add(blastLight);
      let blastT = 0;
      if (root.__CINE3D__) root.__CINE3D__.debris = debris;

      function addFlash(scene) {
        const geo = new THREE.SphereGeometry(0.09, 12, 8);
        const mat = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
        const s = new THREE.Mesh(geo, mat);
        s.visible = false;
        scene.add(s);
        const light = new THREE.PointLight(0xffcf8a, 0, 6, 2);
        scene.add(light);
        return { mesh: s, light };
      }
      const muzzle = addFlash(scene);

      function fireAt(shooter, target) {
        const gunPos = new THREE.Vector3();
        if (shooter.gun) shooter.gun.getWorldPosition(gunPos);
        else gunPos.copy(shooter.root.position).setY(shooter.height * 0.6);
        muzzle.mesh.position.copy(gunPos);
        muzzle.mesh.visible = true;
        muzzle.mesh.material.opacity = 1;
        muzzle.mesh.scale.setScalar(1);
        muzzle.light.position.copy(muzzle.mesh.position);
        muzzle.light.intensity = 3.2;
        gunFlashT = 0.18;
        sparks.spawn(muzzle.mesh.position, 'muzzle', 22, 1.25);
        if (!tracer) {
          const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
          const mat = new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
          tracer = new THREE.Line(geo, mat);
          scene.add(tracer);
        }
        const a = muzzle.mesh.position.clone();
        const b = target.root.position.clone().add(new THREE.Vector3(0, target.height * 0.55, 0));
        tracer.geometry.setFromPoints([a, b]);
        tracer.material.opacity = 0.9;
        if (root.Sound) root.Sound.gunshot();
      }

      function addShield() {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.02, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0x81b64c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
        );
        ring.position.copy(heroEntry.root.position).add(new THREE.Vector3(0, heroEntry.height * 0.55, 0));
        ring.lookAt(camera.position);
        ring.userData.life = 0;
        scene.add(ring);
        shieldRings.push(ring);
      }

      function heroGlide(t) {
        const k = clamp((t - GLIDE_START) / GLIDE_DUR, 0, 1);
        const e = easeInOut(k);
        const p = heroFrom.clone().lerp(heroTo, e);
        p.y = Math.sin(Math.PI * k) * 0.28;
        return p;
      }

      const away = new THREE.Vector3().subVectors(victimFight, heroTo);
      if (away.lengthSq() < 0.01) away.set(1, 0, 0);
      away.normalize();

      // trust the actual geometry: aim the pistols and weapons at the opponent
      if (victimEntry.gun) {
        victimEntry.gun.position.set(-away.x * 0.22, victimEntry.height * 0.58, -away.z * 0.22);
        victimEntry.gun.rotation.y = Math.atan2(away.z, -away.x);
      }
      if (heroEntry.gun) {
        heroEntry.gun.position.set(away.x * 0.24, heroEntry.height * 0.58, away.z * 0.24);
        heroEntry.gun.rotation.y = Math.atan2(-away.z, away.x);
      }
      if (victimEntry.weapon) {
        victimEntry.weapon.position.set(-away.x * 0.2, victimEntry.height * 0.45, -away.z * 0.2);
      }
      if (heroEntry.weapon) {
        heroEntry.weapon.position.set(away.x * 0.2, heroEntry.height * 0.44, away.z * 0.2);
      }

      function duelPose(t) {
        // t: seconds from fight start, 0..3.2. Both fighters keep their own
        // square; only short lunges and recoils are allowed so they never merge.
        const p = {};
        const adv = key(t, [[0, 0], [0.15, 0], [0.25, 0.07], [0.4, 0.01], [0.55, 0.03], [0.72, -0.02], [0.95, 0.02], [1.06, 0.05], [1.16, -0.16], [1.3, -0.12], [1.45, -0.02], [1.7, 0.03], [1.86, 0.08], [2.02, 0.02], [2.18, 0.02], [2.45, 0.02], [2.7, 0.05], [2.86, 0.14], [3.0, 0.08], [3.2, 0.06]]);
        const rec = key(t, [[0, 0], [0.2, 0], [0.3, 0.2], [0.46, 0.12], [0.7, 0.15], [0.95, 0.08], [1.25, 0.1], [1.55, 0.11], [1.75, 0.14], [1.92, 0.26], [2.08, 0.16], [2.35, 0.18], [2.7, 0.2], [2.88, 0.32], [3.2, 0.34]]);
        // the losing piece sidesteps the first strike, then the counter lands
        const dodge = key(t, [[0, 0], [0.6, 0], [0.7, 0.3], [0.82, 0.32], [0.95, 0], [1.5, 0], [1.62, -0.26], [1.74, -0.28], [1.86, 0], [3.2, 0]]);
        const perpX = -away.z;
        const perpZ = away.x;

        p.heroX = away.x * adv;
        p.heroZ = away.z * adv;
        p.heroY = key(t, [[0, 0], [1.7, 0], [1.9, 0.24], [2.12, 0], [2.7, 0], [2.82, 0.1], [3.0, 0], [3.2, 0]]);
        p.heroRotZ = key(t, [[0, 0], [0.4, -5], [0.62, 4], [0.9, -4], [1.2, 3], [1.5, -4], [1.8, 6], [2.1, -3], [2.5, 4], [2.88, 8], [3.2, 0]]);
        p.heroRotY = key(t, [[0, 0], [0.5, -14], [0.9, 10], [1.4, -12], [1.9, 14], [2.4, -16], [2.88, 18], [3.2, 0]]);

        p.vicX = away.x * rec + perpX * dodge;
        p.vicZ = away.z * rec + perpZ * dodge;
        p.vicY = 0;
        p.vicRotZ = key(t, [[0, -10], [0.3, -18], [0.5, -8], [0.9, -4], [1.25, 2], [1.6, 0], [1.95, -18], [2.2, -8], [2.6, -4], [2.88, -22], [3.2, -30]]);
        return p;
      }

      const shockRings = [];
      function explodeEntry(entry) {
        if (!entry) return;
        const mat = entry.color === 'w' ? mats.ivory : mats.ebony;
        const center = entry.root.position.clone();
        const h = entry.height || 1;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.3, 0.4, 44),
          new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(center).setY(0.03);
        scene.add(ring);
        shockRings.push({ mesh: ring, life: 0 });
        for (let i = 0; i < 24; i++) {
          const geo = Math.random() < 0.5
            ? new THREE.TetrahedronGeometry(0.045 + Math.random() * 0.075)
            : new THREE.BoxGeometry(0.04 + Math.random() * 0.07, 0.05 + Math.random() * 0.13, 0.04 + Math.random() * 0.06);
          const m = new THREE.Mesh(geo, mat);
          m.castShadow = true;
          m.position.copy(center).add(new THREE.Vector3((Math.random() - 0.5) * 0.35, Math.random() * h * 0.8 + 0.1, (Math.random() - 0.5) * 0.35));
          scene.add(m);
          debris.push({
            mesh: m,
            v: new THREE.Vector3((Math.random() - 0.5) * 2.6, 0.9 + Math.random() * 2.4, (Math.random() - 0.5) * 2.6),
            spin: new THREE.Vector3((Math.random() - 0.5) * 13, (Math.random() - 0.5) * 13, (Math.random() - 0.5) * 13),
            life: 0,
            max: 1.1 + Math.random() * 0.8,
          });
        }
        entry.root.visible = false;
        blastLight.position.copy(center).setY(0.8);
        blastT = 0.4;
      }

      function cameraState(t) {
        const heroP = heroEntry.root.position;
        const vicP = victimEntry.root.position;
        const mid = heroP.clone().add(vicP).multiplyScalar(0.5);
        const hh = Math.max(0.7, heroEntry.height);
        const vh = Math.max(0.7, victimEntry.height);
        const lookY = Math.min(hh, vh) * 0.85 + 0.08;

        const frames = [
          { t: 0, pos: [7.8, 3.5, 11.0], look: [0, 0.1, 0] },
          { t: 800, pos: [heroP.x + 3.1, 1.15, heroP.z + 3.9], look: [heroP.x, lookY, heroP.z] },
          { t: 2200, pos: [heroP.x + 2.9, 1.05, heroP.z + 3.6], look: [heroP.x, lookY, heroP.z] },
          { t: GLIDE_END - 100, pos: [heroP.x + 2.9, 1.08, heroP.z + 3.6], look: [heroP.x, lookY, heroP.z] },
          { t: GLIDE_END + 400, pos: [mid.x + 2.7, 1.05, mid.z + 3.9], look: [mid.x, lookY, mid.z] },
          { t: FIGHT_AT, pos: [mid.x + 2.3, 0.98, mid.z + 3.7], look: [mid.x, lookY, mid.z] },
          { t: FIGHT_AT + 900, pos: [mid.x + 1.9, 0.9, mid.z + 3.3], look: [mid.x, lookY, mid.z] },
          { t: FIGHT_AT + FIGHT_LEN, pos: [mid.x + 1.7, 0.85, mid.z + 3.0], look: [mid.x, lookY * 0.95, mid.z] },
          { t: REVEAL_AT - 400, pos: [5.4, 3.5, 8.2], look: [0, 0.15, 0] },
          { t: END_AT, pos: [4.8, 3.2, 7.4], look: [0, 0.15, 0] },
        ];
        let a = frames[0];
        let b = frames[0];
        for (let i = 1; i < frames.length; i++) {
          if (t <= frames[i].t) { a = frames[i - 1]; b = frames[i]; break; }
          a = b = frames[i];
        }
        const k = a === b ? 0 : smooth(clamp((t - a.t) / (b.t - a.t), 0, 1));
        const pos = new THREE.Vector3(
          lerp(a.pos[0], b.pos[0], k),
          lerp(a.pos[1], b.pos[1], k),
          lerp(a.pos[2], b.pos[2], k)
        );
        const look = new THREE.Vector3(
          lerp(a.look[0], b.look[0], k),
          lerp(a.look[1], b.look[1], k),
          lerp(a.look[2], b.look[2], k)
        );
        return { pos, look };
      }

      function render() {
        // scene pass
        renderer.setRenderTarget(rtScene);
        renderer.clear();
        renderer.render(scene, camera);

        // bright pass
        brightMat.uniforms.tDiffuse.value = rtScene.texture;
        pass(brightMat, rtA);

        // blur H
        blurMat.uniforms.tDiffuse.value = rtA.texture;
        blurMat.uniforms.dir.value.set(1 / rtA.width, 0);
        pass(blurMat, rtB);

        // blur V
        blurMat.uniforms.tDiffuse.value = rtB.texture;
        blurMat.uniforms.dir.value.set(0, 1 / rtA.height);
        pass(blurMat, rtA);

        // composite
        compMat.uniforms.tScene.value = rtScene.texture;
        compMat.uniforms.tBloom.value = rtA.texture;
        compMat.uniforms.time.value = performance.now() * 0.001;
        compMat.uniforms.reveal.value = 1.0;
        pass(compMat, null);
      }

      let last = performance.now();
      let start = last;
      let shakeAmount = 0;
      const fired = new Set();

      function frame(now) {
        if (done) return;
        const t = now - start;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;

        try {
          // piece motion
          if (t < FIGHT_AT) {
            heroEntry.root.position.copy(heroGlide(t));
            heroEntry.root.rotation.y = 0;
            if (t > GLIDE_END) {
              heroEntry.root.position.copy(heroTo);
            }
          }
          // victim steps aside early so the attacker never lands on top of it
          const stageK = clamp((t - 420) / 800, 0, 1);
          if (stageK > 0) victimEntry.root.position.lerpVectors(victimHome, victimFight, easeInOut(stageK));

          // landing
          if (t > GLIDE_END - 40 && t < GLIDE_END + 40 && !heroEntry.landed) {
            heroEntry.landed = true;
            sparks.spawn(heroTo.clone().setY(0.05), 'dust', 26, 0.8);
            if (root.Sound) root.Sound.move();
            if (capturedEntry) {
              capturedEntry.root.visible = false;
            }
          }

          // duel
          if (t >= FIGHT_AT - 700) {
            heroEntry.weapon.visible = true;
            victimEntry.weapon.visible = true;
            heroEntry.gun.visible = t > FIGHT_AT + 100;
            victimEntry.gun.visible = t > FIGHT_AT + 200;
          }

          if (t >= FIGHT_AT && t <= FIGHT_AT + FIGHT_LEN) {
            const dtSec = (t - FIGHT_AT) / 1000;
            const pose = duelPose(dtSec);
            heroEntry.pivot.position.set(pose.heroX, pose.heroY, pose.heroZ);
            heroEntry.pivot.rotation.set(0, pose.heroRotY * Math.PI / 180, pose.heroRotZ * Math.PI / 180);
            victimEntry.pivot.position.set(pose.vicX, pose.vicY, pose.vicZ);
            victimEntry.pivot.rotation.set(0, 0, pose.vicRotZ * Math.PI / 180);

            // weapon swing
            const swing = key(dtSec, [[0, 0], [0.5, 0], [0.62, -70], [0.8, 40], [0.95, 0], [1.6, -55], [1.85, 55], [2.0, 0], [2.55, -70], [2.8, 60], [3.0, 0], [3.2, 0]]);
            heroEntry.weapon.rotation.z = swing * Math.PI / 180;
            heroEntry.weapon.rotation.y = key(dtSec, [[0, 0], [0.6, -20], [0.8, 24], [1.6, -22], [1.85, 26], [2.55, -26], [2.8, 30], [3.0, 0]]) * Math.PI / 180;
            victimEntry.gun.rotation.z = key(dtSec, [[0, -0.1], [0.3, -0.25], [0.45, -0.05], [0.55, -0.3], [0.9, -0.15], [2.2, -0.15], [2.35, -0.35], [2.45, -0.1]]) * 1;

            // mid-fight board shake
            shakeAmount = key(dtSec, [[0, 0], [0.44, 0], [0.47, 1], [0.55, 0], [1.76, 0], [1.8, 1.2], [1.9, 0], [2.8, 0], [2.85, 1.4], [2.95, 0]]);
          }

          // scripted beats
          const beat = (ms, id, fn) => { if (t >= ms && !fired.has(id)) { fired.add(id); fn(); } };
          beat(FIGHT_AT + FIGHT_LEN * 0.14, 'shot1', () => { fireAt(heroEntry, victimEntry); });
          beat(FIGHT_AT + FIGHT_LEN * 0.26, 'shot2', () => { addShield(); fireAt(victimEntry, heroEntry); });
          beat(FIGHT_AT + FIGHT_LEN * 0.33, 'parry', () => {
            sparks.spawn(heroEntry.root.position.clone().setY(heroEntry.height * 0.5), 'b', 18, 0.9);
          });
          beat(FIGHT_AT + FIGHT_LEN * 0.56, 'slam', () => {
            sparks.spawn(victimEntry.root.position.clone().setY(victimEntry.height * 0.55), 'n', 30, 1.5);
            sparks.spawn(heroEntry.root.position.clone().setY(0.05), 'dust', 18, 0.7);
          });
          beat(FIGHT_AT + FIGHT_LEN * 0.72, 'shot3', () => { addShield(); fireAt(victimEntry, heroEntry); });
          beat(FIGHT_AT + FIGHT_LEN * 0.88, 'finish', () => {
            sparks.spawn(victimEntry.root.position.clone().setY(victimEntry.height * 0.5), opts.kind === 'brilliant' ? 'q' : 'k', 60, 2.1);
            sparks.spawn(victimEntry.root.position.clone().setY(0.08), 'dust', 30, 1.0);
            explodeEntry(victimEntry);
            if (root.Sound) root.Sound.capture(victimEntry.type);
          });

          // gun flash decay
          if (gunFlashT > 0) {
            gunFlashT -= dt;
            muzzle.mesh.material.opacity = Math.max(0, gunFlashT / 0.18);
            muzzle.mesh.scale.setScalar(1 + (0.18 - gunFlashT) * 6);
            muzzle.light.intensity = Math.max(0, (gunFlashT / 0.18) * 3.2);
            if (tracer) tracer.material.opacity = Math.max(0, (gunFlashT / 0.18) * 0.9);
            if (gunFlashT <= 0) {
              muzzle.mesh.visible = false;
              muzzle.light.intensity = 0;
              if (tracer) tracer.material.opacity = 0;
            }
          }

          // flying debris from destroyed pieces
          for (let i = debris.length - 1; i >= 0; i--) {
            const d = debris[i];
            d.life += dt;
            d.v.y -= 4.6 * dt;
            d.mesh.position.addScaledVector(d.v, dt);
            d.mesh.rotation.x += d.spin.x * dt;
            d.mesh.rotation.y += d.spin.y * dt;
            d.mesh.rotation.z += d.spin.z * dt;
            const k = 1 - d.life / d.max;
            d.mesh.scale.setScalar(Math.max(0.01, k));
            if (d.life >= d.max || d.mesh.position.y < -0.6) {
              scene.remove(d.mesh);
              d.mesh.geometry.dispose();
              debris.splice(i, 1);
            }
          }
          if (blastT > 0) {
            blastT -= dt;
            blastLight.intensity = Math.max(0, blastT / 0.4) * 5.5;
          }

          for (let i = shockRings.length - 1; i >= 0; i--) {
            const s = shockRings[i];
            s.life += dt;
            const k = s.life / 0.75;
            s.mesh.scale.setScalar(1 + k * 9);
            s.mesh.material.opacity = Math.max(0, 0.95 * (1 - k));
            if (k >= 1) {
              scene.remove(s.mesh);
              s.mesh.geometry.dispose();
              s.mesh.material.dispose();
              shockRings.splice(i, 1);
            }
          }

          // shield rings
          for (let i = shieldRings.length - 1; i >= 0; i--) {
            const ring = shieldRings[i];
            ring.userData.life += dt;
            const k = ring.userData.life / 0.7;
            ring.scale.setScalar(1 + k * 1.6);
            ring.material.opacity = Math.max(0, 0.9 * (1 - k));
            ring.lookAt(camera.position);
            if (k >= 1) { scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); shieldRings.splice(i, 1); }
          }

          sparks.update(dt);

          // overlay classes
          if (t > FIGHT_AT && !cine.classList.contains('fight')) cine.classList.add('fight');
          if (t > REVEAL_AT && !cine.classList.contains('reveal')) cine.classList.add('reveal');
          if (t > END_AT - 800 && t < END_AT - 700) {
            // settle hero back home
          }
          // settle the staged pieces back onto their real squares before the reveal
          const restoreK = clamp((t - (FIGHT_AT + FIGHT_LEN + 300)) / 700, 0, 1);
          if (restoreK > 0) {
            victimEntry.root.position.lerpVectors(victimFight, victimHome, smooth(restoreK));
            victimEntry.pivot.rotation.z *= 1 - smooth(restoreK);
            victimEntry.pivot.position.multiplyScalar(1 - smooth(restoreK));
          }

          const cam = cameraState(t);
          camera.position.copy(cam.pos);
          camera.position.x += (Math.random() - 0.5) * shakeAmount * 0.08;
          camera.position.y += (Math.random() - 0.5) * shakeAmount * 0.05;
          camera.lookAt(cam.look);

          render();

          if (t > END_AT) { finish(); return; }
          raf = requestAnimationFrame(frame);
        } catch (err) {
          console.error('Cine3D failed', err);
          finish();
        }
      }

      // reveal overlay
      requestAnimationFrame(() => {
        cine.classList.add('visible');
        raf = requestAnimationFrame(frame);
      });
    });
  }

  root.Cine3D = { supported, play };
})(typeof globalThis !== 'undefined' ? globalThis : this);
