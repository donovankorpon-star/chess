/*
 * GAMBIT piece artwork
 * Hand-drawn Staunton-inspired SVG silhouettes. Colors come from CSS
 * custom properties (--pf fill, --ps stroke, --pd detail) so white and
 * black sets share the same geometry.
 */
(function (root) {
  'use strict';

  const S = {
    p: `
      <circle cx="50" cy="30" r="13.5"/>
      <path d="M43.5 43.5 Q50 39.5 56.5 43.5 L55 59 H45 Z"/>
      <path d="M39.5 58 H60.5 L63 66 H37 Z"/>
      <path d="M36 65.5 H64 L69 76 H31 Z"/>
      <rect x="25" y="75" width="50" height="10" rx="4.5"/>
    `,
    n: `
      <path d="M38.5 81
        C36.5 70 41 61.5 51 55.5
        C44 52.5 38.5 48 38.5 42.5
        C38.5 37.5 42.5 34.5 47.5 34.5
        C46.5 29 51 25.5 57 27
        L58.5 18.5 L65.5 26.5
        C72 32.5 72.5 42 67 48
        C63 52.5 62.5 57.5 65.5 63.5
        C69.5 70.5 70 76 69 81 Z"/>
      <circle class="eye" cx="55.5" cy="36.5" r="2.2"/>
      <path class="line" d="M43 42.5 Q48 41 52 43" fill="none"/>
      <path class="line" d="M64 40 C61 47 59 52 61 58" fill="none"/>
      <rect x="29" y="80" width="44" height="8" rx="4"/>
    `,
    b: `
      <circle cx="50" cy="15" r="5.5"/>
      <path d="M50 22
        C60.5 30 68 40 68 49.5
        C68 58 60.5 64 50 66
        C39.5 64 32 58 32 49.5
        C32 40 39.5 30 50 22 Z"/>
      <path class="line" d="M50 33 V52 M42 41 H58" fill="none"/>
      <path d="M38 64.5 H62 L65 70 H35 Z"/>
      <path d="M33 69.5 H67 L73 79 H27 Z"/>
      <rect x="24" y="78" width="52" height="9" rx="4"/>
    `,
    r: `
      <path d="M28 30 V22 h8 v8 h4 v-8 h8 v8 h4 v-8 h8 v8 h4 v-8 h8 v8 v6 l-4 6 v22 H32 V42 l-4 -6 Z"/>
      <path class="line" d="M36 50 V62 M50 46 V62 M64 50 V62" fill="none"/>
      <rect x="28" y="63" width="44" height="7" rx="2.5"/>
      <path d="M32 69.5 H68 L73 79 H27 Z"/>
      <rect x="23" y="78" width="54" height="9" rx="4"/>
    `,
    q: `
      <path d="M28 47 L24 27 L38 37 L44 20.5 L50 34.5 L56 20.5 L62 37 L76 27 L72 47
        C72 55 62 59.5 50 59.5 C38 59.5 28 55 28 47 Z"/>
      <circle cx="24" cy="24.5" r="4"/>
      <circle cx="44" cy="18" r="4"/>
      <circle cx="56" cy="18" r="4"/>
      <circle cx="76" cy="24.5" r="4"/>
      <path class="line" d="M36 43 Q50 50 64 43" fill="none"/>
      <path d="M41 59 H59 L57 66 H43 Z"/>
      <path d="M35 65.5 H65 L69 75 H31 Z"/>
      <rect x="23" y="74" width="54" height="10" rx="4.5"/>
    `,
    k: `
      <path d="M46 9 H54 V17 H62 V25 H54 V33 H46 V25 H38 V17 H46 Z"/>
      <path d="M28 47 C31 37 39 34 43 42 L50 32 L57 42 C61 34 69 37 72 47
        C72 55 62 59.5 50 59.5 C38 59.5 28 55 28 47 Z"/>
      <path class="line" d="M37 44 Q50 50 63 44" fill="none"/>
      <path d="M41 59 H59 L57 66 H43 Z"/>
      <path d="M35 65.5 H65 L69 75 H31 Z"/>
      <rect x="23" y="74" width="54" height="10" rx="4.5"/>
    `,
  };

  function svg(type) {
    const body = S[type];
    if (!body) return '';
    return (
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" ' +
      'fill="var(--pf)" stroke="var(--ps)" stroke-width="3.2" stroke-linejoin="round" ' +
      'stroke-linecap="round" aria-hidden="true">' + body + '</svg>'
    );
  }

  root.Pieces = { svg, types: Object.keys(S) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
