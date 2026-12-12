# GAMBIT · Chess

A complete, dependency-free chess game for the browser with a chess.com-inspired
interface, per-piece capture animations, move ratings and a cinematic for
brilliant moves.

## Run it

Open `index.html` in a browser. No build step, server or internet connection is
required. (A tiny static server also works: `python3 -m http.server`.)

## Features

- **Full chess rules** – legal move generation, castling, en passant, promotion,
  check/checkmate/stalemate, threefold repetition, fifty-move rule and
  insufficient material. Validated with perft against the standard test
  positions.
- **Two ways to play** – against the computer (Easy / Medium / Hard / Master) or
  a local 2-player mode (Player 1 as White, Player 2 as Black, with a Flip
  button to see the board from either side).
- **Move ratings like chess.com** – every move is analysed and labelled
  Brilliant `!!`, Great `!`, Best `★`, Excellent `✓`, Good `●`, Book `❖`,
  Inaccuracy `?!`, Mistake `?`, Miss `×` or Blunder `??`, with per-player
  accuracy percentages. Ratings appear in the move list, not over the board.
- **Capture animations per piece** – capturing a pawn, knight, bishop, rook,
  queen or king each has its own particles, flash colour, shatter motion and
  synthesized sound.
- **3D brilliant-move cinematic** – brilliant moves use the same cinematic as
  checkmates: a low-angle camera tracks the piece across the board, then a 3D
  duel where each piece brings its own weapon (fists, sword, staff, cannon,
  twin blades or greatsword), the defender fires a pistol, and the captured
  piece loses the fight under a teal "BRILLIANT" title. The **Demo ✦** button
  replays an example any time.
- **Checkmate cinematic** – every delivered checkmate triggers a one-time
  low-angle cinematic: the camera tracks the mating piece as it glides to its
  final square, pushes toward the cornered king, the king fires a desperate
  shot that gets deflected, the attacker strikes, and the camera pulls back to
  reveal the final position with a "CHECKMATE" title. It is driven entirely by
  the real final move and position, so it works for any mating piece.
- **WebGL cinematic for brilliant moves and checkmates** – when Three.js is
  available the duel plays as a real 3D scene: a wooden board with all pieces
  standing in 3D, PBR materials and shadows, procedural studio reflections,
  a film-style camera rig, and a hand-written bloom/grade post pipeline. The
  CSS cinematic stays as an automatic fallback if WebGL is unavailable.
- **Everything is local** – custom SVG pieces, procedural 3D geometry and
  textures, canvas particle effects and WebAudio sounds. The only third-party
  file is the vendored `vendor/three.min.js`; no images, fonts or audio files.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | chess.com-inspired dark theme, board, cinematic |
| `engine.js` | 0x88 chess rules engine, SAN/FEN, perft |
| `ai.js` | evaluation, alpha-beta search, move classification |
| `pieces.js` | hand-drawn SVG chessmen |
| `fx.js` | particle effects, capture flourishes, CSS cinematic fallback |
| `cine3d.js` | WebGL cinematic: procedural 3D pieces, board, camera, duel, bloom |
| `vendor/three.min.js` | vendored Three.js (r147) used by the 3D cinematic |
| `sound.js` | WebAudio synthesized sounds |
| `main.js` | game controller and interface wiring |

## Notes

The analysis engine is a lightweight in-browser search, so move ratings are a
close approximation of chess.com's Game Review rather than an exact match.
For developers, `window.__GAMBIT__` exposes the game state and a few helpers in
the browser console.
