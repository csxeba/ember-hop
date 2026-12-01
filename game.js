// Ember Hop - Lanternfish Games (fictional studio, workshop demo)
const T = 32, W = 120, H = 14, PW = 24, PH = 28;
const SPAWN = { x: 64, y: 12 * T - PH };

function buildLevel() {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let x = 0; x < W; x++) { g[12][x] = '#'; g[13][x] = '#'; }
  const pit = (x, w) => { for (let i = x; i < x + w; i++) { g[12][i] = '.'; g[13][i] = '~'; } };
  const spikes = (x, w) => { for (let i = x; i < x + w; i++) g[11][i] = '^'; };
  const plat = (x, y, w) => { for (let i = x; i < x + w; i++) g[y][i] = '#'; };

  spikes(12, 1); pit(18, 3); spikes(27, 2); pit(34, 4);
  plat(40, 11, 3); pit(51, 3);
  g[11][57] = 'F';
  spikes(61, 2); pit(66, 7); plat(69, 11, 2);
  spikes(77, 1); spikes(86, 1);
  pit(92, 3); spikes(100, 2);
  g[11][110] = 'D';
  return g;
}

function createGame() {
  const level = buildLevel();
  const lava = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (level[y][x] === '~') lava.push({ x, y });
  }
  return {
    level, lava, particles: [],
    p: { ...SPAWN, vx: 0, vy: 0, ground: false },
    ticks: 0, deaths: 0, flag: false, won: false, jumpHeld: false, jumps: 0,
  };
}

function solidAt(g, px, py) {
  return tileAt(g, px, py) === '#';
}

function tileAt(g, px, py) {
  const row = g.level[Math.floor(py / T)];
  return (row && row[Math.floor(px / T)]) || '.';
}

function hits(g, p) {
  return solidAt(g, p.x, p.y) || solidAt(g, p.x + PW - 1, p.y) ||
    solidAt(g, p.x, p.y + PH - 1) || solidAt(g, p.x + PW - 1, p.y + PH - 1);
}

function die(g) {
  g.deaths++;
  // save progress on death so a reload doesn't lose the run
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem('ember-hop', JSON.stringify({ time: g.ticks, deaths: g.deaths }));
  } catch (e) { /* storage blocked: progress just isn't saved */ }
  Object.assign(g.p, SPAWN, { vx: 0, vy: 0, ground: false });
  g.jumps = 0;
}

function step(g, input) {
  if (g.won) return;
  g.ticks++;
  const p = g.p;

  if (input.left) p.vx -= 0.45;
  if (input.right) p.vx += 0.45;
  if (!input.left && !input.right) p.vx *= p.ground ? 0.94 : 0.99;
  p.vx = Math.max(-5, Math.min(5, p.vx));

  // double jump: one extra jump in the air, refilled on landing
  if (p.ground) g.jumps = 0;
  if (input.jump && !g.jumpHeld) {
    if (p.ground) { p.vy = -10.5; g.jumps = 1; p.ground = false; }
    else if (g.jumps < 2) { p.vy = -9; g.jumps = 2; }
  }
  g.jumpHeld = input.jump;
  p.vy = Math.min(14, p.vy + 0.55);

  p.x += p.vx;
  if (p.x < 0) { p.x = 0; p.vx = 0; }
  if (p.x > W * T - PW) { p.x = W * T - PW; p.vx = 0; }
  if (hits(g, p)) {
    // snap flush against the wall instead of stopping short or overlapping it
    p.x = p.vx > 0 ? Math.floor((p.x + PW - 1) / T) * T - PW : (Math.floor(p.x / T) + 1) * T;
    p.vx = 0;
  }

  p.y += p.vy;
  p.ground = false;
  if (hits(g, p)) {
    if (p.vy > 0) { p.y = Math.floor((p.y + PH) / T) * T - PH; p.ground = true; }
    else p.y = (Math.floor(p.y / T) + 1) * T;
    p.vy = 0;
  }
  // gravity only sinks 0.55px into the floor every other tick; probe 1px below so standing counts as grounded
  if (p.vy >= 0 && (solidAt(g, p.x, p.y + PH) || solidAt(g, p.x + PW - 1, p.y + PH))) p.ground = true;

  // hazards: feet for spikes (lower half of the tile), any corner for lava
  const feetY = p.y + PH - 1;
  for (const fx of [p.x, p.x + PW - 1]) {
    const t = tileAt(g, fx, feetY);
    if (t === '~' || (t === '^' && feetY % T >= 16)) return die(g);
  }
  if (p.y > H * T) return die(g);

  const mid = tileAt(g, p.x + PW / 2, p.y + PH / 2);
  if (mid === 'F') g.flag = true;
  if (mid === 'D') g.won = true;

  // lava embers
  if (g.ticks % 8 === 0) {
    for (const l of g.lava) {
      g.particles.push({
        x: (l.x + Math.random()) * T, y: l.y * T,
        vx: (Math.random() - 0.5) * 3, vy: -(6 + Math.random() * 5), life: 180,
      });
    }
  }
  for (const e of g.particles) {
    e.vy += 0.25;
    e.life--;
    // move one axis at a time and bounce off walls/floors instead of entering them
    e.x += e.vx;
    if (solidAt(g, e.x, e.y)) { e.x -= e.vx; e.vx = -e.vx * 0.5; }
    e.y += e.vy;
    if (solidAt(g, e.x, e.y)) { e.y -= e.vy; e.vy = -e.vy * 0.5; }
    // embers that touch the player fizzle out instead of passing through
    if (e.x >= p.x && e.x < p.x + PW && e.y >= p.y && e.y < p.y + PH) e.life = 0;
  }
  // drop embers that fell below the level or burned out so the list stays small
  g.particles = g.particles.filter(e => e.y < H * T && e.life > 0);
}

if (typeof module !== 'undefined') module.exports = { createGame, step, T, W, H };

// ---------------------------------------------------------------- browser
if (typeof document !== 'undefined') {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const C = { bg: '#1b1e2b', ground: '#4a5578', spike: '#262a3a', lava: '#ff6a2b', ember: '#ffb347', player: '#7cf0c8', flag: '#f4d35e', door: '#b28dff', text: '#e8ecf8' };
  const keys = {};
  const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump' };
  let g = createGame();

  addEventListener('keydown', e => {
    if (e.code === 'KeyR') g = createGame();
    if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = false; });

  function draw() {
    const cam = Math.max(0, Math.min(W * T - cv.width, g.p.x - 300));
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < H; y++) for (let x = Math.floor(cam / T); x <= Math.floor((cam + cv.width) / T) && x < W; x++) {
      const t = g.level[y][x], sx = x * T - cam, sy = y * T;
      if (t === '#') { ctx.fillStyle = C.ground; ctx.fillRect(sx, sy, T, T); }
      if (t === '~') { ctx.fillStyle = C.lava; ctx.fillRect(sx, sy + 8, T, T - 8); }
      if (t === '^') {
        ctx.fillStyle = C.spike;
        ctx.beginPath(); ctx.moveTo(sx, sy + T); ctx.lineTo(sx + T / 2, sy + 10); ctx.lineTo(sx + T, sy + T); ctx.fill();
      }
      if (t === 'F') {
        ctx.fillStyle = C.text; ctx.fillRect(sx + 6, sy - 16, 3, T + 16);
        ctx.fillStyle = C.flag; ctx.fillRect(sx + 9, g.flag ? sy - 16 : sy + 12, 18, 12);
      }
      if (t === 'D') { ctx.fillStyle = C.door; ctx.fillRect(sx + 4, sy - 16, T - 8, T + 16); }
    }
    ctx.fillStyle = C.ember;
    for (const e of g.particles) ctx.fillRect(e.x - cam, e.y, 3, 3);
    ctx.fillStyle = C.player;
    ctx.fillRect(g.p.x - cam, g.p.y, PW, PH);

    ctx.fillStyle = C.text;
    ctx.font = '16px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`time ${(g.ticks / 60).toFixed(1)}s   deaths ${g.deaths}`, 12, 24);
    if (g.won) {
      ctx.textAlign = 'center';
      ctx.font = '28px monospace';
      ctx.fillText('You made it!', cv.width / 2, 170);
      ctx.font = '16px monospace';
      ctx.fillText(`${(g.ticks / 60).toFixed(1)}s, ${g.deaths} deaths. Now tell us in the chat what annoyed you.`, cv.width / 2, 205);
      ctx.fillText('R to play again', cv.width / 2, 235);
    }
  }

  // fixed 60 Hz simulation so high-refresh monitors play at the same speed
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc = Math.min(acc + now - last, 250);
    last = now;
    while (acc >= 1000 / 60) {
      step(g, keys);
      acc -= 1000 / 60;
    }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
