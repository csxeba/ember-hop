// Performance gate: simulates 3 minutes of play and fails if the game got slow.
//   node bench.js          -> prints a summary, exit 1 when over budget
//   node bench.js --csv    -> per-second rows (second,particles,frame_ms) on stdout
const assert = require('assert');
const { createGame, step } = require('./game.js');

const BUDGET_MS = 0.1, SECONDS = 180;
const csv = process.argv.includes('--csv');
const g = createGame();
const rows = [];

for (let s = 0; s < SECONDS; s++) {
  const t0 = performance.now();
  // a bot that walks right and hops now and then; it dies a lot, like our playtesters
  for (let i = 0; i < 60; i++) step(g, { right: true, jump: (g.ticks % 45) < 5 });
  rows.push({ s: s + 1, n: g.particles.length, ms: (performance.now() - t0) / 60 });
}

assert(g.deaths > 0 || g.won, 'bot never moved: step() is not simulating');

const last = rows.slice(-10).reduce((a, r) => a + r.ms, 0) / 10;
if (csv) {
  console.log('second,particles,frame_ms');
  for (const r of rows) console.log(`${r.s},${r.n},${r.ms.toFixed(4)}`);
} else {
  console.log(`first 10s: ${(rows.slice(0, 10).reduce((a, r) => a + r.ms, 0) / 10).toFixed(3)} ms/step`);
  console.log(`last 10s:  ${last.toFixed(3)} ms/step   particles alive: ${g.particles.length}`);
  console.log(`budget:    ${BUDGET_MS} ms/step -> ${last <= BUDGET_MS ? 'PASS' : 'FAIL'}`);
}
process.exit(last <= BUDGET_MS ? 0 : 1);
