/*
 * GAMBIT puzzle set
 * Every line starts with the solver's move and alternates sides.
 * Moves are UCI-ish: from + to (+ promotion letter).
 * All lines are checked against the engine (legal moves, forced finish).
 */
(function (root) {
  'use strict';
  root.PUZZLES = [
    // ---------------------------------------------------------- easy
    { id: 'e1', difficulty: 'easy', theme: 'Back-rank mate', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', solution: ['a1a8'] },
    { id: 'e2', difficulty: 'easy', theme: 'Queen mate', fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', solution: ['d1d8'] },
    { id: 'e3', difficulty: 'easy', theme: 'Smothered mate', fen: '6rk/6pp/8/4N3/8/8/8/6K1 w - - 0 1', solution: ['e5f7'] },
    { id: 'e4', difficulty: 'easy', theme: 'Bishop mate', fen: 'k7/3N4/1K6/8/8/8/2B5/8 w - - 0 1', solution: ['c2e4'] },
    { id: 'e5', difficulty: 'easy', theme: 'Pawn mate', fen: '7k/5K1p/6P1/8/8/8/8/8 w - - 0 1', solution: ['g6g7'] },

    // -------------------------------------------------------- medium
    { id: 'm1', difficulty: 'medium', theme: 'Queen sacrifice', fen: '5rk1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', solution: ['e2e8', 'f8e8', 'e1e8'] },
    { id: 'm2', difficulty: 'medium', theme: 'Double rook sacrifice', fen: '4rrk1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', solution: ['e2e8', 'f8e8', 'e1e8'] },
    { id: 'm3', difficulty: 'medium', theme: 'Knight fork', fen: '2q1k3/8/8/5N2/8/8/4P3/4K3 w - - 0 1', solution: ['f5d6', 'e8e7', 'd6c8'] },
    { id: 'm4', difficulty: 'medium', theme: 'Back-rank deflection', fen: '1r4k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', solution: ['e2e8', 'b8e8', 'e1e8'] },

    // ---------------------------------------------------------- hard
    { id: 'h1', difficulty: 'hard', theme: 'Smothered legacy', fen: '5r1k/6pp/4Q2N/8/8/8/8/6K1 w - - 0 1', solution: ['e6g8', 'f8g8', 'h6f7'] },
    { id: 'h2', difficulty: 'hard', theme: 'Rook deflection', fen: '2r3k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', solution: ['e2e8', 'c8e8', 'e1e8'] },
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
