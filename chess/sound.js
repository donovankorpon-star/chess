/*
 * GAMBIT sound
 * Tiny WebAudio synth: no audio files, all sounds generated on the fly.
 */
(function (root) {
  'use strict';

  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!enabled) return null;
    try {
      if (!ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function tone(freq, opts) {
    const c = ensure();
    if (!c) return;
    const o = Object.assign({ dur: 0.15, type: 'sine', gain: 0.04, when: 0, slide: null, attack: 0.006 }, opts);
    const t0 = c.currentTime + o.when;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type;
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t0 + o.dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.gain, t0 + o.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.02);
  }

  function noise(opts) {
    const c = ensure();
    if (!c) return;
    const o = Object.assign({ dur: 0.1, gain: 0.03, when: 0, freq: 1200, q: 0.9, type: 'bandpass' }, opts);
    const t0 = c.currentTime + o.when;
    const len = Math.max(1, Math.floor(c.sampleRate * o.dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = o.type;
    filter.frequency.setValueAtTime(o.freq, t0);
    filter.Q.value = o.q;
    const g = c.createGain();
    g.gain.setValueAtTime(o.gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t0);
  }

  const Sound = {
    setEnabled(v) { enabled = !!v; if (enabled) ensure(); },
    isEnabled() { return enabled; },

    move() {
      noise({ dur: 0.035, gain: 0.02, freq: 2200, q: 1.4 });
      tone(150, { dur: 0.06, gain: 0.028, slide: 90, type: 'sine' });
    },

    select() {
      tone(640, { dur: 0.03, gain: 0.012, type: 'triangle' });
    },

    capture(type) {
      noise({ dur: 0.16, gain: 0.05, freq: 700, q: 0.7 });
      tone(110, { dur: 0.16, gain: 0.05, slide: 55, type: 'sine' });
      switch (type) {
        case 'p':
          tone(190, { dur: 0.1, gain: 0.02, type: 'triangle' });
          break;
        case 'n':
          tone(520, { dur: 0.16, gain: 0.022, slide: 280, type: 'triangle' });
          break;
        case 'b':
          tone(1046, { dur: 0.5, gain: 0.014, type: 'sine' });
          tone(1568, { dur: 0.42, gain: 0.008, type: 'sine', when: 0.02 });
          break;
        case 'r':
          tone(72, { dur: 0.3, gain: 0.055, slide: 44, type: 'sine' });
          noise({ dur: 0.22, gain: 0.03, freq: 380, q: 0.6 });
          break;
        case 'q':
          [392, 523, 659].forEach((f, i) => tone(f, { dur: 0.55, gain: 0.018, when: i * 0.035, type: 'sine' }));
          noise({ dur: 0.35, gain: 0.018, freq: 3400, q: 1.2, when: 0.02 });
          break;
        case 'k':
          tone(98, { dur: 0.9, gain: 0.06, type: 'sine' });
          tone(147, { dur: 0.8, gain: 0.03, type: 'triangle' });
          break;
        default:
          break;
      }
    },

    check() {
      tone(880, { dur: 0.07, gain: 0.025, type: 'triangle' });
      tone(1175, { dur: 0.1, gain: 0.02, type: 'triangle', when: 0.075 });
    },

    gunshot() {
      noise({ dur: 0.16, gain: 0.09, freq: 1900, q: 0.55 });
      noise({ dur: 0.34, gain: 0.045, freq: 420, q: 0.7, when: 0.02 });
      tone(85, { dur: 0.22, gain: 0.07, slide: 42, type: 'sine' });
    },

    brilliant() {
      tone(55, { dur: 1.2, gain: 0.07, type: 'sine' });
      [392, 523, 659, 784, 1046].forEach((f, i) =>
        tone(f, { dur: 0.7, gain: 0.018, when: 0.1 + i * 0.085, type: 'triangle' })
      );
      noise({ dur: 0.9, gain: 0.012, freq: 5200, q: 1.6, when: 0.12 });
    },

    end(win) {
      if (win) {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, { dur: 0.5, gain: 0.022, when: i * 0.11, type: 'triangle' }));
      } else {
        [392, 330, 262].forEach((f, i) => tone(f, { dur: 0.55, gain: 0.022, when: i * 0.13, type: 'triangle' }));
      }
    },

    error() {
      tone(160, { dur: 0.12, gain: 0.03, type: 'square', slide: 120 });
    },
  };

  root.Sound = Sound;
})(typeof globalThis !== 'undefined' ? globalThis : this);
