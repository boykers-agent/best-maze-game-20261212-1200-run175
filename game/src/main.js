// Tidebound — The Coral Current Maze.
// Swim a turtle through six procedural coral reefs. Arrow currents carry you
// extra cells, tide gates bar the shortcut loops on a 9-second tide cycle,
// three pearls open the great clam, and sharks, eels and jellyfish object.
//
// Controls: WASD / arrows to swim, click or tap a cell to pathfind there,
// swipe to step, H help, P pause, M mute, R restart reef.

import { DIRS, LEVELS, generateReef, swimStep, routeTo, walkDistances, passageOpen, idx, cellX, cellY } from './maze.js';
import { ReefAudio } from './audio.js';
import { hashSeed } from './random.js';
import {
  roundRect, label, drawTurtle, drawShark, drawEel, drawJelly, drawPearl,
  drawClam, drawUrchin, drawStarfish, drawShieldPickup, drawHeart,
} from './render.js';

const W = 1280, H = 720;
const BOARD = { x: 18, y: 78, w: 910, h: 622 };
const PANEL = { x: 944, y: 78, w: 318, h: 622 };
const TIDE_PERIOD = 9;      // seconds per full tide cycle
const TIDE_OPEN_FRAC = 0.62; // gates open for the first 62% of the cycle
const CORAL = ['#ff7b6b', '#ff9e64', '#f15bb5', '#9b5de5', '#ff5964', '#fb8b24'];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const audio = new ReefAudio();

const game = {
  mode: 'title', helpFrom: 'title',
  seed: Number(params.get('seed')) || (1 + Math.floor(Math.random() * 99999)),
  level: 0, reef: null,
  player: { cell: 0, x: 0, y: 0, angle: -Math.PI / 2, queue: [], hop: null },
  enemies: [], pearlsGot: new Set(), visited: new Set(),
  hearts: 3, shield: false, score: 0, levelStartScore: 0,
  levelTime: 0, totalTime: 0, levelSteps: 0, totalSteps: 0,
  path: [], held: [], lastStepAt: 0, invulnUntil: 0,
  message: '', messageUntil: 0, floaters: [], bubbles: [], bursts: [],
  clearBonus: 0, grade: '', best: 0, buttons: [], shake: 0, gateWasOpen: true,
};
try { game.best = Number(localStorage.getItem('tidebound-best')) || 0; } catch { game.best = 0; }

const now = () => performance.now() / 1000;
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const tidePos = (t) => ((t % TIDE_PERIOD) + TIDE_PERIOD) % TIDE_PERIOD / TIDE_PERIOD;
const gatesOpen = (t) => tidePos(t) < TIDE_OPEN_FRAC;

function say(text, seconds = 3.2) {
  game.message = text;
  game.messageUntil = now() + seconds;
}

function floater(cell, text, color = '#fff3b0') {
  const p = cellCenter(cell);
  game.floaters.push({ x: p.x, y: p.y - 14, text, color, born: now() });
}

function burst(cell, color, n = 16) {
  const p = cellCenter(cell);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 24 + Math.random() * 70;
    game.bursts.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
      r: 2 + Math.random() * 3.5, color, born: now(), life: 0.55 + Math.random() * 0.4 });
  }
}

// ---------- level setup ----------

function loadLevel(level, { keepScore = true } = {}) {
  game.level = level;
  game.reef = generateReef(game.seed, level);
  const reef = game.reef;
  game.player = { cell: reef.start, x: cellX(reef, reef.start), y: cellY(reef, reef.start),
    angle: -Math.PI / 2, queue: [], hop: null };
  game.pearlsGot = new Set();
  game.visited = new Set();
  game.shield = false;
  game.path = [];
  game.levelTime = 0;
  game.levelSteps = 0;
  if (!keepScore) { game.score = 0; game.totalTime = 0; game.totalSteps = 0; game.hearts = 3; }
  game.levelStartScore = game.score;
  game.enemies = reef.spawns.map((s, i) => ({
    kind: s.kind, cell: s.cell, home: s.cell,
    x: cellX(reef, s.cell), y: cellY(reef, s.cell),
    angle: Math.PI, phase: i * 1.7, waypoint: null,
    interval: s.kind === 'shark' ? 0.66 : s.kind === 'eel' ? 0.82 : 1.0,
    nextMove: now() + 0.8 + i * 0.35,
  }));
  markVisited(reef.start);
  say(`Reef ${level + 1} — ${reef.spec.name}. Gather 3 pearls, then reach the clam!`, 4);
}

function markVisited(cell) {
  const reef = game.reef;
  const cx = cellX(reef, cell), cy = cellY(reef, cell);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = cx + dx, y = cy + dy;
    if (x >= 0 && y >= 0 && x < reef.w && y < reef.h) game.visited.add(idx(reef, x, y));
  }
}

// ---------- movement ----------

function tryStep(dir) {
  const t = now();
  if (game.mode !== 'play' || game.player.hop || game.player.queue.length) return false;
  if (t - game.lastStepAt < 0.09) return false;
  const reef = game.reef;
  const via = swimStep(reef, game.player.cell, dir, gatesOpen(t));
  game.player.angle = Math.atan2(DIRS[dir].dy, DIRS[dir].dx);
  if (!via.length) {
    audio.bump();
    game.shake = 0.16;
    const gate = reef.gateOn.get(`${game.player.cell}:${dir}`);
    if (gate && !gatesOpen(t)) say('The tide gate is shut — it reopens when the tide turns. 🌊');
    game.lastStepAt = t;
    return false;
  }
  game.lastStepAt = t;
  game.levelSteps++;
  game.totalSteps++;
  const rode = via.length > 1;
  game.player.queue = via.slice();
  if (rode) { audio.current(); say('Whoosh — the current carries you! ➤', 1.6); }
  else audio.swim();
  return true;
}

function enterCell(cell) {
  const reef = game.reef;
  game.player.cell = cell;
  markVisited(cell);
  const pearlAt = reef.pearls.indexOf(cell);
  if (pearlAt >= 0 && !game.pearlsGot.has(pearlAt)) {
    game.pearlsGot.add(pearlAt);
    game.score += 250;
    audio.pearl(game.pearlsGot.size);
    burst(cell, '#ffe9f4', 22);
    floater(cell, '+250 🦪');
    if (game.pearlsGot.size === 3) {
      audio.clamOpen();
      say('All 3 pearls! The great clam is open — swim to the gold glow! ✨', 4.5);
    } else {
      say(`Pearl ${game.pearlsGot.size} of 3 gathered. ${3 - game.pearlsGot.size} to go!`);
    }
  }
  const pickup = reef.pickups.get(cell);
  if (pickup) {
    reef.pickups.delete(cell);
    if (pickup === 'shield') {
      game.shield = true;
      audio.pickup();
      floater(cell, 'Bubble shield! 🛡', '#bdefff');
      say('Bubble shield on — it absorbs one sting or bite.');
    } else {
      game.score += 100;
      if (game.hearts < 5) game.hearts++;
      audio.pickup();
      burst(cell, '#ffb703', 18);
      floater(cell, '+100 ⭐', '#ffd166');
      say('Starfish! +100 and a heart restored.');
    }
  }
  if (reef.urchins.has(cell)) hurt('Ouch — sea urchin spines! 🖤');
  if (cell === reef.exit) {
    if (game.pearlsGot.size === 3) levelCleared();
    else say(`The clam is locked — it needs ${3 - game.pearlsGot.size} more pearl(s). 🔒`, 3.5);
  }
}

function hurt(reason) {
  const t = now();
  if (t < game.invulnUntil || game.mode !== 'play') return;
  game.invulnUntil = t + 2.2;
  game.path = [];
  if (game.shield) {
    game.shield = false;
    audio.shieldPop();
    burst(game.player.cell, '#aee9ff', 20);
    say('Your bubble shield popped and saved you! 🫧');
    return;
  }
  game.hearts--;
  audio.hurt();
  game.shake = 0.3;
  burst(game.player.cell, '#ff5964', 20);
  floater(game.player.cell, '−1 ♥', '#ff8fa3');
  if (game.hearts <= 0) {
    game.mode = 'over';
    audio.gameOver();
    saveBest();
  } else {
    say(`${reason} ${game.hearts} heart(s) left.`);
  }
}

function levelCleared() {
  const reef = game.reef;
  const timeBonus = Math.max(0, Math.round((reef.spec.parTime - game.levelTime) * 5));
  const stepBonus = Math.max(0, (reef.par - game.levelSteps) * 10);
  game.clearBonus = 500 + timeBonus + stepBonus;
  game.score += game.clearBonus;
  burst(reef.exit, '#ffd166', 34);
  if (game.level >= LEVELS.length - 1) {
    game.grade = computeGrade();
    game.mode = 'victory';
    audio.victory();
    saveBest();
  } else {
    game.mode = 'clear';
    audio.clear();
  }
}

function computeGrade() {
  const parTime = LEVELS.reduce((s, l) => s + l.parTime, 0);
  const ratio = game.score / 5200;
  if (ratio >= 0.92 && game.hearts >= 3) return 'S';
  if (ratio >= 0.78) return 'A';
  if (ratio >= 0.62 || game.totalTime <= parTime) return 'B';
  if (ratio >= 0.45) return 'C';
  return 'D';
}

function saveBest() {
  if (game.score > game.best) {
    game.best = game.score;
    try { localStorage.setItem('tidebound-best', String(game.best)); } catch { /* private mode */ }
  }
}

function nextLevel() {
  if (game.hearts < 3) game.hearts = Math.min(3, game.hearts + 1);
  loadLevel(game.level + 1);
  game.mode = 'play';
}

function newGame(seed = game.seed) {
  game.seed = seed;
  loadLevel(0, { keepScore: false });
  game.mode = 'play';
}

// ---------- enemies ----------

function walkNeighbours(cell, gateOpen) {
  const reef = game.reef;
  const out = [];
  for (let d = 0; d < 4; d++) {
    if (!passageOpen(reef, cell, d, gateOpen)) continue;
    const nx = cellX(reef, cell) + DIRS[d].dx, ny = cellY(reef, cell) + DIRS[d].dy;
    if (nx < 0 || ny < 0 || nx >= reef.w || ny >= reef.h) continue;
    out.push({ cell: idx(reef, nx, ny), dir: d });
  }
  return out;
}

function enemyStep(e, t) {
  const reef = game.reef;
  const gateOpen = gatesOpen(t);
  const options = walkNeighbours(e.cell, gateOpen);
  if (!options.length) return;
  let choice = null;
  if (e.kind === 'shark') {
    // Hunt by walking distance when close; otherwise patrol at random.
    const dist = walkDistances(reef, game.player.cell);
    const here = dist[e.cell];
    if (here >= 0 && here <= 10) {
      choice = options.reduce((best, o) =>
        (dist[o.cell] >= 0 && (best === null || dist[o.cell] < dist[best.cell])) ? o : best, null);
    }
  } else if (e.kind === 'eel') {
    // Swim a beat between waypoints spread across the reef.
    if (e.waypoint === null || e.cell === e.waypoint) {
      const dist = walkDistances(reef, e.cell);
      const far = [];
      for (let i = 0; i < dist.length; i++) if (dist[i] >= 8) far.push(i);
      e.waypoint = far.length ? far[Math.floor(Math.random() * far.length)] : reef.start;
    }
    const route = routeTo(reef, e.cell, e.waypoint, gateOpen);
    if (route && route.length) {
      const d = route[0];
      choice = options.find((o) => o.dir === d) || null;
      // routeTo may plan a current-carry; eels swim cell to cell, so only
      // accept the first hop if it is a plain neighbouring cell.
      if (choice && Math.abs(cellX(reef, choice.cell) - cellX(reef, e.cell)) +
          Math.abs(cellY(reef, choice.cell) - cellY(reef, e.cell)) !== 1) choice = null;
    }
  }
  if (!choice) choice = options[Math.floor(Math.random() * options.length)];
  e.cell = choice.cell;
  e.angle = Math.atan2(DIRS[choice.dir].dy, DIRS[choice.dir].dx);
}

// ---------- update ----------

function update(dt, t) {
  // Ambient bubbles drift up through the board.
  if (Math.random() < dt * 7 && game.bubbles.length < 46) {
    game.bubbles.push({ x: BOARD.x + Math.random() * BOARD.w, y: BOARD.y + BOARD.h,
      r: 1.5 + Math.random() * 4, v: 14 + Math.random() * 30, wob: Math.random() * 6.28 });
  }
  for (const b of game.bubbles) { b.y -= b.v * dt; b.x += Math.sin(t * 2 + b.wob) * 9 * dt; }
  game.bubbles = game.bubbles.filter((b) => b.y > BOARD.y - 8);
  game.floaters = game.floaters.filter((f) => t - f.born < 1.25);
  game.bursts = game.bursts.filter((b) => t - b.born < b.life);
  for (const b of game.bursts) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 55 * dt; }
  if (game.shake > 0) game.shake -= dt;
  if (shot) return; // staged screenshots: animate paint, freeze the simulation

  const open = gatesOpen(t);
  if (open !== game.gateWasOpen) {
    game.gateWasOpen = open;
    if (game.mode === 'play') {
      audio.gate();
      say(open ? 'The tide turns — gates swing open! 🌊' : 'The tide ebbs — gates are shut.', 2.2);
    }
  }
  if (game.mode !== 'play') return;
  game.levelTime += dt;
  game.totalTime += dt;
  if (Math.random() < dt * 0.14) audio.bubble();

  // Player hopping through queued cells (a current carry queues several).
  const p = game.player;
  if (!p.hop && p.queue.length) {
    const target = p.queue.shift();
    p.hop = { fromX: p.x, fromY: p.y, toX: cellX(game.reef, target), toY: cellY(game.reef, target),
      target, start: t, dur: 0.13 };
    p.angle = Math.atan2(p.hop.toY - p.hop.fromY, p.hop.toX - p.hop.fromX);
  }
  if (p.hop) {
    const k = Math.min(1, (t - p.hop.start) / p.hop.dur);
    const ease = k * k * (3 - 2 * k);
    p.x = p.hop.fromX + (p.hop.toX - p.hop.fromX) * ease;
    p.y = p.hop.fromY + (p.hop.toY - p.hop.fromY) * ease;
    if (k >= 1) {
      const target = p.hop.target;
      p.hop = null;
      enterCell(target);
    }
  } else if (game.path.length) {
    const dir = game.path[0];
    if (tryStep(dir)) game.path.shift();
    else game.path = []; // blocked (a gate shut) — stop rather than grind
  } else if (game.held.length) {
    tryStep(game.held[game.held.length - 1]);
  }

  // Enemies glide cell to cell.
  for (const e of game.enemies) {
    if (t >= e.nextMove) {
      enemyStep(e, t);
      e.nextMove = t + e.interval * (0.92 + Math.random() * 0.16);
    }
    const tx = cellX(game.reef, e.cell), ty = cellY(game.reef, e.cell);
    const k = Math.min(1, dt * 5.2);
    e.x += (tx - e.x) * k;
    e.y += (ty - e.y) * k;
    if (e.cell === game.player.cell && game.mode === 'play') {
      hurt(e.kind === 'shark' ? 'The shark nipped you! 🦈'
        : e.kind === 'eel' ? 'The eel zapped you! ⚡' : 'Jellyfish sting! 🪼');
      e.cell = e.home; // startled back to its corner
      e.x = cellX(game.reef, e.cell); e.y = cellY(game.reef, e.cell);
      e.nextMove = t + 1.4;
    }
  }
}

// ---------- geometry ----------

function boardGeom() {
  const reef = game.reef;
  const cell = Math.min(BOARD.w / reef.w, BOARD.h / reef.h);
  return { cell, ox: BOARD.x + (BOARD.w - cell * reef.w) / 2, oy: BOARD.y + (BOARD.h - cell * reef.h) / 2 };
}
function cellCenter(cell) {
  const { cell: s, ox, oy } = boardGeom();
  return { x: ox + (cellX(game.reef, cell) + 0.5) * s, y: oy + (cellY(game.reef, cell) + 0.5) * s, s };
}
function pointCenter(px, py) {
  const { cell: s, ox, oy } = boardGeom();
  return { x: ox + (px + 0.5) * s, y: oy + (py + 0.5) * s, s };
}

// ---------- drawing ----------

function drawBackground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b7ea4');
  g.addColorStop(0.55, '#075e80');
  g.addColorStop(1, '#043d57');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // God rays
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#c9f6ff';
  for (let i = 0; i < 6; i++) {
    const x = 90 + i * 215 + Math.sin(t * 0.24 + i * 1.6) * 26;
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + 62, 0); ctx.lineTo(x + 190, H); ctx.lineTo(x + 30, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Sandy floor strip
  ctx.fillStyle = '#e8d39a';
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 64) ctx.lineTo(x, H - 12 - Math.sin(x * 0.013 + 2) * 6);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
}

function drawTopBar(t) {
  ctx.fillStyle = 'rgba(3,42,60,.72)';
  roundRect(ctx, 14, 10, W - 28, 56, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,235,255,.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  label(ctx, '🌊 TIDEBOUND', 34, 38, { size: 27, color: '#ffffff', weight: 900 });
  label(ctx, 'the coral current maze', 272, 40, { size: 16, color: '#aee9ff', weight: 600 });
  label(ctx, `seed ${game.seed}`, 520, 39, { size: 15, color: '#ffe9a8', weight: 700 });
  const open = gatesOpen(t);
  label(ctx, open ? '🌊 tide gates OPEN' : '🌊 tide gates SHUT', 640, 39,
    { size: 16, color: open ? '#8ff5c8' : '#ffb3ab', weight: 800 });
  addButton('help', 936, 20, 96, 36, '❓ Help (H)');
  addButton('sound', 1042, 20, 104, 36, audio.muted ? '🔇 Sound' : '🔊 Sound');
  addButton('restart', 1156, 20, 104, 36, '↺ Reef (R)');
}

function addButton(id, x, y, w, h, text, { fill = 'rgba(10,90,120,.9)', size = 15 } = {}) {
  game.buttons.push({ id, x, y, w, h });
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(160,240,255,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 1, { size, align: 'center', color: '#eafcff', weight: 800 });
}

function drawBoard(t) {
  const reef = game.reef;
  const { cell: s, ox, oy } = boardGeom();
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
  // Board frame + water
  ctx.fillStyle = 'rgba(2,34,50,.55)';
  roundRect(ctx, BOARD.x - 4, BOARD.y - 4, BOARD.w + 8, BOARD.h + 8, 16); ctx.fill();
  const water = ctx.createLinearGradient(0, BOARD.y, 0, BOARD.y + BOARD.h);
  water.addColorStop(0, '#19b8d6');
  water.addColorStop(1, '#0a7fa8');
  ctx.fillStyle = water;
  roundRect(ctx, ox - 6, oy - 6, reef.w * s + 12, reef.h * s + 12, 12); ctx.fill();

  // Cells: charted sand-bright, uncharted a shade deeper (still readable).
  for (let y = 0; y < reef.h; y++) for (let x = 0; x < reef.w; x++) {
    const i = idx(reef, x, y);
    const seen = game.visited.has(i);
    const checker = (x + y) % 2 === 0;
    ctx.fillStyle = seen
      ? (checker ? '#a8ecf5' : '#8fe3f2')
      : (checker ? '#35b6d4' : '#2aa9c9');
    ctx.fillRect(ox + x * s + 0.5, oy + y * s + 0.5, s - 1, s - 1);
    // Sand speckles on charted cells
    if (seen && hashSeed(game.seed, i, 'sand') % 3 === 0) {
      ctx.fillStyle = 'rgba(232,211,154,.8)';
      const hx = hashSeed(i, 'sx') % 100 / 100, hy = hashSeed(i, 'sy') % 100 / 100;
      ctx.beginPath(); ctx.arc(ox + (x + 0.2 + hx * 0.6) * s, oy + (y + 0.2 + hy * 0.6) * s, 2.1, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(ox + (x + 0.7 - hx * 0.4) * s, oy + (y + 0.75 - hy * 0.4) * s, 1.6, 0, 7); ctx.fill();
    }
  }

  // Current tiles: bright swirl + big white arrow, chevrons streaming.
  for (const [cell, dir] of reef.currents) {
    const c = cellCenter(cell);
    ctx.fillStyle = 'rgba(0,105,170,.5)';
    roundRect(ctx, c.x - s * 0.46, c.y - s * 0.46, s * 0.92, s * 0.92, s * 0.18); ctx.fill();
    ctx.strokeStyle = 'rgba(190,250,255,.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(Math.atan2(DIRS[dir].dy, DIRS[dir].dx));
    for (let k = 0; k < 2; k++) {
      const off = ((t * 1.5 + k * 0.5) % 1 - 0.5) * s * 0.62;
      ctx.globalAlpha = 0.95 - Math.abs(off) / (s * 0.75);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(3, s * 0.11); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(off - s * 0.14, -s * 0.2);
      ctx.lineTo(off + s * 0.12, 0);
      ctx.lineTo(off - s * 0.14, s * 0.2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Click-path preview dots
  if (game.path.length) {
    let cell = game.player.cell;
    ctx.fillStyle = 'rgba(255,209,102,.95)';
    for (const dir of game.path) {
      const via = swimStep(reef, cell, dir, gatesOpen(t));
      if (!via.length) break;
      cell = via[via.length - 1];
      const c = cellCenter(cell);
      ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(3, s * 0.09), 0, 7); ctx.fill();
    }
  }

  // Pickups, hazards, pearls, clam
  for (const [cell, kind] of reef.pickups) {
    const c = cellCenter(cell);
    if (kind === 'shield') drawShieldPickup(ctx, c.x, c.y, s, t);
    else drawStarfish(ctx, c.x, c.y, s, t);
  }
  for (const cell of reef.urchins) {
    const c = cellCenter(cell);
    drawUrchin(ctx, c.x, c.y, s, t + cell);
  }
  reef.pearls.forEach((cell, i) => {
    if (game.pearlsGot.has(i)) return;
    const c = cellCenter(cell);
    drawPearl(ctx, c.x, c.y, s, t + i * 2.1);
  });
  const clam = cellCenter(reef.exit);
  drawClam(ctx, clam.x, clam.y, s, t, game.pearlsGot.size, game.pearlsGot.size === 3);
  const startC = cellCenter(reef.start);
  label(ctx, '⌂', startC.x, startC.y + s * 0.3, { size: Math.max(13, s * 0.4), align: 'center', color: 'rgba(4,70,95,.75)' });

  // Objective chevron over nearest pearl (or the clam)
  const target = objectiveCell();
  if (target !== null && game.mode === 'play') {
    const c = cellCenter(target);
    const bob = Math.sin(t * 4) * 3;
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#b97d06'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(c.x - 10, c.y - s * 0.72 + bob);
    ctx.lineTo(c.x + 10, c.y - s * 0.72 + bob);
    ctx.lineTo(c.x, c.y - s * 0.5 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  drawWalls(t);
  drawGates(t);

  // Enemies then turtle
  for (const e of game.enemies) {
    const c = pointCenter(e.x, e.y);
    if (e.kind === 'shark') drawShark(ctx, c.x, c.y, s * 0.92, e.angle, t + e.phase);
    else if (e.kind === 'eel') drawEel(ctx, c.x, c.y, s * 0.92, e.angle, t + e.phase);
    else drawJelly(ctx, c.x, c.y, s * 0.9, t, e.phase);
  }
  const pc = pointCenter(game.player.x, game.player.y);
  drawTurtle(ctx, pc.x, pc.y, s * 0.95, game.player.angle, t,
    { shield: game.shield, blink: t < game.invulnUntil && game.mode === 'play' });

  // Bubbles + bursts + floaters
  ctx.strokeStyle = 'rgba(220,250,255,.65)'; ctx.lineWidth = 1.2;
  for (const b of game.bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.stroke(); }
  for (const b of game.bursts) {
    ctx.globalAlpha = Math.max(0, 1 - (t - b.born) / b.life);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of game.floaters) {
    const k = (t - f.born) / 1.25;
    ctx.globalAlpha = 1 - k * k;
    label(ctx, f.text, f.x, f.y - k * 38, { size: 19, align: 'center', color: f.color, weight: 900 });
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function objectiveCell() {
  const reef = game.reef;
  if (game.pearlsGot.size === 3) return reef.exit;
  const dist = walkDistances(reef, game.player.cell);
  let best = null, bestD = Infinity;
  reef.pearls.forEach((cell, i) => {
    if (!game.pearlsGot.has(i) && dist[cell] >= 0 && dist[cell] < bestD) { bestD = dist[cell]; best = cell; }
  });
  return best;
}

function drawWalls(t) {
  const reef = game.reef;
  const { cell: s, ox, oy } = boardGeom();
  ctx.lineCap = 'round';
  const seg = (x1, y1, x2, y2, key) => {
    const color = CORAL[hashSeed(game.seed, key, 'coral') % CORAL.length];
    ctx.strokeStyle = 'rgba(70,20,50,.35)';
    ctx.lineWidth = Math.max(7, s * 0.24);
    ctx.beginPath(); ctx.moveTo(x1, y1 + 2.5); ctx.lineTo(x2, y2 + 2.5); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(6, s * 0.2);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.beginPath(); ctx.moveTo(x1, y1 - s * 0.045); ctx.lineTo(x2, y2 - s * 0.045); ctx.stroke();
    // Coral polyps
    ctx.fillStyle = 'rgba(255,240,230,.85)';
    const n = 2 + hashSeed(key, 'polyps') % 3;
    for (let i = 0; i < n; i++) {
      const f = (hashSeed(key, i, 'pf') % 100) / 100;
      ctx.beginPath();
      ctx.arc(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, Math.max(1.6, s * 0.045), 0, 7);
      ctx.fill();
    }
  };
  for (let y = 0; y < reef.h; y++) for (let x = 0; x < reef.w; x++) {
    const i = idx(reef, x, y);
    const px = ox + x * s, py = oy + y * s;
    if (reef.walls[i] & 1) seg(px, py, px + s, py, `n${i}`);
    if (reef.walls[i] & 8) seg(px, py, px, py + s, `w${i}`);
    if (x === reef.w - 1 && (reef.walls[i] & 2)) seg(px + s, py, px + s, py + s, `e${i}`);
    if (y === reef.h - 1 && (reef.walls[i] & 4)) seg(px, py + s, px + s, py + s, `s${i}`);
  }
  // Kelp tufts swaying at some wall corners
  ctx.strokeStyle = 'rgba(16,150,90,.85)';
  ctx.lineWidth = Math.max(2.4, s * 0.07);
  for (let y = 0; y <= reef.h; y++) for (let x = 0; x <= reef.w; x++) {
    if (hashSeed(game.seed, x, y, 'kelp') % 7 !== 0) continue;
    const px = ox + x * s, py = oy + y * s;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(px + k * 3, py);
      ctx.quadraticCurveTo(px + k * 5 + Math.sin(t * 1.8 + x + k) * 4, py - s * 0.22,
        px + k * 6 + Math.sin(t * 1.8 + x * 2 + k) * 6, py - s * 0.4);
      ctx.stroke();
    }
  }
}

function drawGates(t) {
  const reef = game.reef;
  const { cell: s, ox, oy } = boardGeom();
  const pos = tidePos(t);
  // Smooth open amount: full open, quick close at the ebb, quick reopen.
  let openAmt;
  if (pos < TIDE_OPEN_FRAC - 0.05) openAmt = 1;
  else if (pos < TIDE_OPEN_FRAC) openAmt = 1 - (pos - (TIDE_OPEN_FRAC - 0.05)) / 0.05;
  else if (pos > 0.95) openAmt = (pos - 0.95) / 0.05;
  else openAmt = 0;
  const warning = pos > TIDE_OPEN_FRAC - 0.11 && pos < TIDE_OPEN_FRAC && Math.floor(t * 6) % 2 === 0;
  for (const gate of reef.gates) {
    const ax = cellX(reef, gate.a), ay = cellY(reef, gate.a);
    const mx = ox + (ax + 0.5 + DIRS[gate.dir].dx * 0.5) * s;
    const my = oy + (ay + 0.5 + DIRS[gate.dir].dy * 0.5) * s;
    const vertical = gate.dir === 1 || gate.dir === 3; // passage runs horizontally, bars vertical
    ctx.save();
    ctx.translate(mx, my);
    if (!vertical) ctx.rotate(Math.PI / 2);
    const span = s * (1 - openAmt * 0.6);
    // Posts
    ctx.fillStyle = '#0b6e63';
    roundRect(ctx, -s * 0.09, -s * 0.56, s * 0.18, s * 0.16, 3); ctx.fill();
    roundRect(ctx, -s * 0.09, s * 0.4, s * 0.18, s * 0.16, 3); ctx.fill();
    // Bars
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = warning ? '#ffd166' : openAmt > 0.5 ? 'rgba(20,184,166,.45)' : '#14b8a6';
      roundRect(ctx, i * s * 0.2 - s * 0.055, -span / 2, s * 0.11, span, s * 0.05);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,60,55,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // Crossbar + tide pips
    ctx.fillStyle = warning ? '#ffb703' : '#0d9488';
    roundRect(ctx, -s * 0.34, -s * 0.06, s * 0.68, s * 0.12, s * 0.05); ctx.fill();
    label(ctx, openAmt > 0.5 ? '🌊' : '⛔', 0, -s * 0.72, { size: Math.max(14, s * 0.46), align: 'center' });
    ctx.restore();
  }
}

function drawPanel(t) {
  const reef = game.reef;
  ctx.fillStyle = 'rgba(3,42,60,.78)';
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(140,235,255,.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  const x = PANEL.x + 18, w = PANEL.w - 36;
  let y = PANEL.y + 30;
  label(ctx, `REEF ${game.level + 1} / ${LEVELS.length}`, x, y, { size: 14, color: '#8ff5c8', weight: 900 });
  label(ctx, reef.spec.name, x + w, y, { size: 17, color: '#ffffff', align: 'right', weight: 900 });
  y += 30;
  // Progress pips for reefs
  for (let i = 0; i < LEVELS.length; i++) {
    ctx.fillStyle = i < game.level ? '#2ee6a8' : i === game.level ? '#ffd166' : 'rgba(255,255,255,.22)';
    roundRect(ctx, x + i * (w / LEVELS.length), y - 5, w / LEVELS.length - 6, 10, 5); ctx.fill();
  }
  y += 28;
  // Pearls + hearts
  label(ctx, 'PEARLS', x, y, { size: 13, color: '#aee9ff', weight: 900 });
  for (let i = 0; i < 3; i++) {
    const px = x + 76 + i * 34;
    ctx.beginPath(); ctx.arc(px, y, 12, 0, 7);
    ctx.fillStyle = i < game.pearlsGot.size ? '#ffe9f4' : 'rgba(255,255,255,.14)';
    ctx.fill();
    ctx.strokeStyle = i < game.pearlsGot.size ? '#f2a9c9' : 'rgba(255,255,255,.4)';
    ctx.lineWidth = 2; ctx.stroke();
    if (i < game.pearlsGot.size) label(ctx, '✓', px, y + 1, { size: 14, align: 'center', color: '#c9184a', weight: 900 });
  }
  label(ctx, game.pearlsGot.size === 3 ? 'CLAM OPEN!' : 'clam locked',
    x + w, y, { size: 14, align: 'right', weight: 900, color: game.pearlsGot.size === 3 ? '#ffd166' : '#9fc6d8' });
  y += 34;
  label(ctx, 'HEARTS', x, y, { size: 13, color: '#aee9ff', weight: 900 });
  for (let i = 0; i < 5; i++) drawHeart(ctx, x + 84 + i * 30, y, 26, i < game.hearts);
  if (game.shield) label(ctx, '🛡 shield on', x + w, y, { size: 14, align: 'right', color: '#bdefff', weight: 800 });
  y += 40;
  const charted = Math.round(100 * game.visited.size / (reef.w * reef.h));
  const rows = [
    ['SCORE', game.score.toLocaleString(), `best ${Math.max(game.best, game.score).toLocaleString()}`],
    ['TIME', fmtTime(game.levelTime), `par ${fmtTime(reef.spec.parTime)}`],
    ['STEPS', String(game.levelSteps), `par ${reef.par}`],
    ['CHARTED', `${charted}%`, `${game.visited.size}/${reef.w * reef.h} cells`],
  ];
  for (const [k, v, sub] of rows) {
    label(ctx, k, x, y, { size: 13, color: '#aee9ff', weight: 900 });
    label(ctx, v, x + 118, y, { size: 19, color: '#ffffff', weight: 900 });
    label(ctx, sub, x + w, y, { size: 13, align: 'right', color: '#9fc6d8', weight: 700 });
    y += 29;
  }
  y += 4;
  // Tide meter
  const pos = tidePos(t), open = gatesOpen(t);
  label(ctx, '🌊 TIDE GATES', x, y, { size: 13, color: '#aee9ff', weight: 900 });
  label(ctx, open ? `OPEN · shut in ${Math.ceil((TIDE_OPEN_FRAC - pos) * TIDE_PERIOD)}s`
    : `SHUT · open in ${Math.ceil((1 - pos) * TIDE_PERIOD)}s`,
    x + w, y, { size: 13.5, align: 'right', weight: 900, color: open ? '#8ff5c8' : '#ffb3ab' });
  y += 16;
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  roundRect(ctx, x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = '#2ee6a8';
  roundRect(ctx, x, y, w * TIDE_OPEN_FRAC, 13, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,89,100,.75)';
  roundRect(ctx, x + w * TIDE_OPEN_FRAC, y, w * (1 - TIDE_OPEN_FRAC), 13, 6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + pos * w, y + 6.5, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = '#075e80'; ctx.lineWidth = 2.5; ctx.stroke();
  y += 34;
  // Objective
  ctx.fillStyle = 'rgba(255,209,102,.14)';
  roundRect(ctx, x - 6, y - 15, w + 12, 34, 9); ctx.fill();
  label(ctx, game.pearlsGot.size === 3
    ? '✨ Objective: swim into the open clam!'
    : `🦪 Objective: pearl ${game.pearlsGot.size + 1} of 3 — follow ▼`,
    x, y + 2, { size: 14.5, color: '#ffe9a8', weight: 800 });
  y += 34;
  drawMinimap(x, y, w, 98);
  y += 112;
  // Legend
  label(ctx, 'REEF GUIDE', x, y, { size: 13, color: '#aee9ff', weight: 900 });
  y += 22;
  const legend = [
    ['➤', '#7dd7ff', 'current — carries you onward'],
    ['🌊', '#2ee6a8', 'tide gate — shut on the ebb'],
    ['🦈', '#cfe8f5', 'shark hunts · eel patrols · jelly drifts'],
    ['🖤', '#ffb3ab', 'urchin spines cost a heart'],
  ];
  for (const [icon, color, text] of legend) {
    label(ctx, icon, x + 9, y, { size: 15, align: 'center', color, weight: 900 });
    label(ctx, text, x + 28, y, { size: 13.5, color: '#d9f4ff', weight: 600 });
    y += 21;
  }
  y += 6;
  label(ctx, 'WASD / arrows swim · click a cell to pathfind', x, y, { size: 13, color: '#9fc6d8', weight: 700 });
  y += 20;
  label(ctx, 'swipe steps · H help · P pause · M mute', x, y, { size: 13, color: '#9fc6d8', weight: 700 });
}

function drawMinimap(x, y, w, h) {
  const reef = game.reef;
  ctx.fillStyle = 'rgba(2,30,46,.85)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(140,235,255,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  const s = Math.min((w - 16) / reef.w, (h - 16) / reef.h);
  const ox = x + (w - s * reef.w) / 2, oy = y + (h - s * reef.h) / 2;
  for (let cy = 0; cy < reef.h; cy++) for (let cx = 0; cx < reef.w; cx++) {
    const i = idx(reef, cx, cy);
    ctx.fillStyle = game.visited.has(i) ? 'rgba(120,225,245,.5)' : 'rgba(70,140,170,.28)';
    ctx.fillRect(ox + cx * s, oy + cy * s, s - 0.5, s - 0.5);
    if (reef.currents.has(i)) {
      ctx.fillStyle = '#bdefff';
      ctx.fillRect(ox + (cx + 0.3) * s, oy + (cy + 0.3) * s, s * 0.4, s * 0.4);
    }
  }
  ctx.strokeStyle = 'rgba(255,150,130,.8)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let cy = 0; cy < reef.h; cy++) for (let cx = 0; cx < reef.w; cx++) {
    const i = idx(reef, cx, cy), px = ox + cx * s, py = oy + cy * s;
    if (reef.walls[i] & 1) { ctx.moveTo(px, py); ctx.lineTo(px + s, py); }
    if (reef.walls[i] & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + s); }
  }
  ctx.stroke();
  const dot = (cell, color, r = 3.4) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cellX(reef, cell) + 0.5) * s, oy + (cellY(reef, cell) + 0.5) * s, r, 0, 7);
    ctx.fill();
  };
  reef.pearls.forEach((cell, i) => { if (!game.pearlsGot.has(i)) dot(cell, '#ffd6ec', 3.8); });
  dot(reef.exit, game.pearlsGot.size === 3 ? '#ffd166' : '#b79ced', 4.4);
  for (const e of game.enemies) dot(e.cell, '#ff5964', 3);
  dot(game.player.cell, '#ffffff', 4.6);
  ctx.strokeStyle = '#177a4c'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (cellX(reef, game.player.cell) + 0.5) * s, oy + (cellY(reef, game.player.cell) + 0.5) * s, 4.6, 0, 7);
  ctx.stroke();
  label(ctx, 'MAP', x + 10, y + 13, { size: 11, color: '#aee9ff', weight: 900 });
}

function drawMessage(t) {
  if (!game.message || t > game.messageUntil) return;
  ctx.font = '800 17px "Trebuchet MS", sans-serif';
  const w = Math.min(BOARD.w - 30, ctx.measureText(game.message).width + 44);
  const x = BOARD.x + (BOARD.w - w) / 2, y = BOARD.y + BOARD.h - 46;
  ctx.fillStyle = 'rgba(3,42,60,.88)';
  roundRect(ctx, x, y, w, 38, 19); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  label(ctx, game.message, BOARD.x + BOARD.w / 2, y + 20, { size: 17, align: 'center', color: '#fff7d6', weight: 800 });
}

// ---------- overlays ----------

function overlayCard(w, h) {
  ctx.fillStyle = 'rgba(2,26,40,.62)';
  ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#0a6a8f');
  g.addColorStop(1, '#05425f');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(160,240,255,.75)'; ctx.lineWidth = 2.5; ctx.stroke();
  return { x, y, w, h };
}

function drawTitle(t) {
  const c = overlayCard(760, 540);
  const cx = W / 2;
  label(ctx, '🌊 TIDEBOUND', cx, c.y + 62, { size: 58, align: 'center', color: '#ffffff', weight: 900 });
  label(ctx, '— the coral current maze —', cx, c.y + 104, { size: 21, align: 'center', color: '#aee9ff', weight: 700 });
  drawTurtle(ctx, cx - 190, c.y + 185, 74, -0.35, t, { shield: true });
  drawPearl(ctx, cx - 62, c.y + 185, 62, t);
  drawClam(ctx, cx + 66, c.y + 190, 66, t, 3, true);
  drawShark(ctx, cx + 196, c.y + 185, 66, Math.PI, t);
  const lines = [
    'Six procedural reefs. In each, gather 🦪 3 pearls to open the great clam,',
    'then swim out through it — before the sharks, eels and jellies stop you.',
    '➤ Arrow currents carry you extra cells. 🌊 Tide gates shut on the ebb.',
  ];
  lines.forEach((line, i) =>
    label(ctx, line, cx, c.y + 268 + i * 30, { size: 18.5, align: 'center', color: '#eafcff', weight: 650 }));
  label(ctx, 'WASD / arrows swim · click or tap a cell to pathfind · swipe steps',
    cx, c.y + 372, { size: 16.5, align: 'center', color: '#ffe9a8', weight: 800 });
  label(ctx, `seed ${game.seed} — share it with ?seed=${game.seed} · best ${game.best.toLocaleString()}`,
    cx, c.y + 400, { size: 15, align: 'center', color: '#9fc6d8', weight: 700 });
  addButton('start', cx - 150, c.y + 428, 300, 58, '▶  Dive in!', { fill: '#0d9e75', size: 24 });
  label(ctx, 'H for the full reef guide', cx, c.y + 512, { size: 14, align: 'center', color: '#9fc6d8', weight: 600 });
}

function drawHelp(t) {
  const c = overlayCard(820, 580);
  const cx = W / 2, x = c.x + 56;
  label(ctx, '❓ Reef guide', cx, c.y + 48, { size: 36, align: 'center', color: '#ffffff', weight: 900 });
  const rows = [
    ['🐢', 'You are the turtle. Swim with WASD / arrow keys, swipe, or click any cell —'],
    ['', 'the gold dots preview the path, currents and all.'],
    ['🦪', 'Collect all 3 pearls in a reef to open the great clam (top-right), then'],
    ['', 'swim into it. The gold ▼ always points at your next objective.'],
    ['➤', 'Current tiles carry you one extra cell in the arrow direction and chain.'],
    ['', 'They are shortcuts — and sometimes a one-way ride past a pearl.'],
    ['🌊', 'Tide gates bar the shortcut loops. Open 5.6s, shut 3.4s, every 9s cycle.'],
    ['', 'Watch the tide meter; a shut gate can delay you, never strand you.'],
    ['🦈', 'Sharks hunt by scent when close, eels patrol a beat, jellies drift.'],
    ['🖤', 'Urchin spines, bites and stings cost a heart. A 🛡 bubble shield absorbs'],
    ['', 'one hit; ⭐ starfish restore a heart. Chart cells to fill the map.'],
    ['🏆', 'Score: pearls 250 · starfish 100 · reef bonus for beating par time/steps.'],
    ['', 'Clear all 6 reefs for a grade. H help · P pause · M mute · R restart.'],
  ];
  rows.forEach(([icon, text], i) => {
    const y = c.y + 102 + i * 31;
    if (icon) label(ctx, icon, x + 14, y, { size: 20, align: 'center' });
    label(ctx, text, x + 46, y, { size: 17.5, color: '#eafcff', weight: 600 });
  });
  addButton('close-help', cx - 130, c.y + 508, 260, 50, 'Back to the reef', { fill: '#0d9e75', size: 19 });
}

function drawPause() {
  const c = overlayCard(460, 300);
  const cx = W / 2;
  label(ctx, '⏸ Paused', cx, c.y + 70, { size: 40, align: 'center', color: '#ffffff', weight: 900 });
  label(ctx, 'The tide waits for no turtle… well, just this once.', cx, c.y + 116,
    { size: 16, align: 'center', color: '#aee9ff', weight: 600 });
  addButton('resume', cx - 130, c.y + 150, 260, 54, '▶  Keep swimming', { fill: '#0d9e75', size: 20 });
  addButton('quit-title', cx - 130, c.y + 218, 260, 46, 'Back to title', { size: 17 });
}

function statLines(cx, y, lines) {
  lines.forEach(([k, v], i) => {
    label(ctx, k, cx - 170, y + i * 34, { size: 18, color: '#aee9ff', weight: 800 });
    label(ctx, v, cx + 170, y + i * 34, { size: 19, align: 'right', color: '#ffffff', weight: 900 });
  });
}

function drawClear(t) {
  const c = overlayCard(620, 470);
  const cx = W / 2;
  label(ctx, '✨ Reef cleared!', cx, c.y + 58, { size: 42, align: 'center', color: '#ffffff', weight: 900 });
  drawClam(ctx, cx, c.y + 138, 72, t, 3, true);
  statLines(cx, c.y + 212, [
    [`Reef ${game.level + 1} — ${game.reef.spec.name}`, ''],
    ['Time', `${fmtTime(game.levelTime)}  (par ${fmtTime(game.reef.spec.parTime)})`],
    ['Steps', `${game.levelSteps}  (par ${game.reef.par})`],
    ['Clear bonus', `+${game.clearBonus}`],
    ['Score', game.score.toLocaleString()],
  ]);
  addButton('next', cx - 160, c.y + 392, 320, 56,
    `▶  Reef ${game.level + 2}: ${LEVELS[game.level + 1].name}`, { fill: '#0d9e75', size: 20 });
}

function drawVictory(t) {
  const c = overlayCard(700, 540);
  const cx = W / 2;
  label(ctx, '🏆 Heart of the Reef!', cx, c.y + 56, { size: 44, align: 'center', color: '#ffffff', weight: 900 });
  label(ctx, 'All six reefs cleared — the clam\'s treasure is yours.', cx, c.y + 96,
    { size: 18, align: 'center', color: '#aee9ff', weight: 650 });
  // Grade medallion
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx, c.y + 176, 52, 0, 7); ctx.fill();
  ctx.strokeStyle = '#b97d06'; ctx.lineWidth = 4; ctx.stroke();
  label(ctx, game.grade, cx, c.y + 178, { size: 58, align: 'center', color: '#7a4300', weight: 900 });
  drawTurtle(ctx, cx - 150, c.y + 176, 66, -0.3, t, { shield: true });
  drawPearl(ctx, cx + 150, c.y + 176, 58, t);
  statLines(cx, c.y + 268, [
    ['Final score', game.score.toLocaleString()],
    ['Best score', Math.max(game.best, game.score).toLocaleString()],
    ['Total time', fmtTime(game.totalTime)],
    ['Total steps', String(game.totalSteps)],
    ['Hearts left', '♥'.repeat(Math.max(0, game.hearts))],
    ['Seed', String(game.seed)],
  ]);
  addButton('again', cx - 230, c.y + 462, 220, 54, '↺  Same seed', { size: 19 });
  addButton('new-seed', cx + 10, c.y + 462, 220, 54, '🎲  New reefs', { fill: '#0d9e75', size: 19 });
}

function drawGameOver(t) {
  const c = overlayCard(620, 480);
  const cx = W / 2;
  label(ctx, '🪼 The reef wins… this time', cx, c.y + 60, { size: 38, align: 'center', color: '#ffffff', weight: 900 });
  drawJelly(ctx, cx, c.y + 150, 76, t, 0);
  statLines(cx, c.y + 232, [
    ['Reached', `Reef ${game.level + 1} — ${game.reef.spec.name}`],
    ['Score', game.score.toLocaleString()],
    ['Best score', Math.max(game.best, game.score).toLocaleString()],
    ['Seed', String(game.seed)],
  ]);
  addButton('retry', cx - 230, c.y + 392, 220, 54, '↺  Retry seed', { size: 19 });
  addButton('new-seed', cx + 10, c.y + 392, 220, 54, '🎲  New reefs', { fill: '#0d9e75', size: 19 });
}

function draw(t) {
  game.buttons = [];
  drawBackground(t);
  drawTopBar(t);
  drawBoard(t);
  drawPanel(t);
  if (game.mode === 'play') drawMessage(t);
  if (game.mode === 'title') drawTitle(t);
  else if (game.mode === 'help') drawHelp(t);
  else if (game.mode === 'pause') drawPause();
  else if (game.mode === 'clear') drawClear(t);
  else if (game.mode === 'victory') drawVictory(t);
  else if (game.mode === 'over') drawGameOver(t);
}

// ---------- input ----------

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
};

function pressButton(id) {
  audio.ensure();
  if (id === 'help') { game.helpFrom = game.mode === 'help' ? 'play' : game.mode; game.mode = 'help'; }
  else if (id === 'close-help') game.mode = game.helpFrom === 'help' ? 'play' : game.helpFrom;
  else if (id === 'sound') audio.toggleMute();
  else if (id === 'restart') { if (game.mode !== 'title') restartReef(); }
  else if (id === 'start') newGame();
  else if (id === 'resume') game.mode = 'play';
  else if (id === 'quit-title') { loadLevel(0, { keepScore: false }); game.mode = 'title'; }
  else if (id === 'next') nextLevel();
  else if (id === 'again' || id === 'retry') newGame(game.seed);
  else if (id === 'new-seed') newGame(1 + Math.floor(Math.random() * 99999));
}

function restartReef() {
  game.score = game.levelStartScore;
  if (game.hearts < 3) game.hearts = 3;
  const level = game.level;
  loadLevel(level);
  game.score = game.levelStartScore;
  game.mode = 'play';
  say('Reef restarted — fresh water, same coral. ↺');
}

window.addEventListener('keydown', (ev) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
  audio.ensure();
  if (ev.code in KEY_DIRS) {
    const dir = KEY_DIRS[ev.code];
    if (!game.held.includes(dir)) game.held.push(dir);
    if (game.mode === 'play') { game.path = []; tryStep(dir); }
    return;
  }
  if (ev.repeat) return;
  if (ev.code === 'KeyM') audio.toggleMute();
  else if (ev.code === 'KeyH') pressButton(game.mode === 'help' ? 'close-help' : 'help');
  else if (ev.code === 'KeyP' || ev.code === 'Escape') {
    if (game.mode === 'play') game.mode = 'pause';
    else if (game.mode === 'pause') game.mode = 'play';
    else if (game.mode === 'help') pressButton('close-help');
  } else if (ev.code === 'KeyR') { if (game.mode !== 'title') restartReef(); }
  else if (ev.code === 'Enter' || ev.code === 'Space') {
    if (game.mode === 'title') newGame();
    else if (game.mode === 'clear') nextLevel();
    else if (game.mode === 'victory' || game.mode === 'over') newGame(game.seed);
    else if (game.mode === 'pause') game.mode = 'play';
    else if (game.mode === 'help') pressButton('close-help');
  }
});
window.addEventListener('keyup', (ev) => {
  if (ev.code in KEY_DIRS) game.held = game.held.filter((d) => d !== KEY_DIRS[ev.code]);
});

let pointerDown = null;
canvas.addEventListener('pointerdown', (ev) => {
  canvas.focus();
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  pointerDown = {
    x: (ev.clientX - rect.left) * W / rect.width,
    y: (ev.clientY - rect.top) * H / rect.height,
  };
});
canvas.addEventListener('pointerup', (ev) => {
  if (!pointerDown) return;
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) * W / rect.width;
  const y = (ev.clientY - rect.top) * H / rect.height;
  const dx = x - pointerDown.x, dy = y - pointerDown.y;
  pointerDown = null;
  const button = game.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (button) { pressButton(button.id); return; }
  if (game.mode !== 'play') return;
  if (Math.hypot(dx, dy) > 26) { // swipe = one step
    game.path = [];
    tryStep(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
    return;
  }
  // Click / tap: pathfind to that cell under the real swim rules.
  const { cell: s, ox, oy } = boardGeom();
  const cx = Math.floor((x - ox) / s), cy = Math.floor((y - oy) / s);
  if (cx < 0 || cy < 0 || cx >= game.reef.w || cy >= game.reef.h) return;
  const goal = idx(game.reef, cx, cy);
  const route = routeTo(game.reef, game.player.cell, goal, gatesOpen(now()));
  if (route && route.length) {
    game.path = route;
    say('Swimming there — gold dots mark the route. 🐢', 1.8);
  } else if (routeTo(game.reef, game.player.cell, goal, true)) {
    say('That way is barred by a shut tide gate — wait for the tide. 🌊');
  } else {
    say('No swim route reaches that cell from here.');
  }
});

// ---------- staged screenshots (?shot=play|start|end|help) ----------

function stageShot(kind) {
  if (kind === 'start') {
    loadLevel(0, { keepScore: false });
    game.mode = 'title';
    return;
  }
  if (kind === 'end') {
    loadLevel(5, { keepScore: false });
    game.score = 4860; game.best = 4860; game.hearts = 4;
    game.totalTime = 512; game.totalSteps = 286; game.grade = 'S';
    game.pearlsGot = new Set([0, 1, 2]);
    for (let i = 0; i < game.reef.w * game.reef.h; i++) if (i % 5 !== 0) game.visited.add(i);
    game.mode = 'victory';
    return;
  }
  // play / help: mid-reef action on reef 3, two pearls in hand.
  loadLevel(2, { keepScore: false });
  const reef = game.reef;
  game.score = 1840; game.hearts = 3; game.shield = true;
  game.levelTime = 47; game.levelSteps = 38;
  game.pearlsGot = new Set([0, 1]);
  const dist = walkDistances(reef, reef.start);
  for (let i = 0; i < dist.length; i++) if (dist[i] >= 0 && dist[i] <= 24) game.visited.add(i);
  // Park the turtle mid-reef, a few cells from the last pearl.
  const pearl = reef.pearls[2];
  const distPearl = walkDistances(reef, pearl);
  let park = reef.start, bestScore = -Infinity;
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] < 12 || distPearl[i] < 4 || distPearl[i] > 9) continue;
    if (reef.urchins.has(i) || reef.currents.has(i)) continue;
    const px = cellX(reef, i), py = cellY(reef, i);
    if (px < 2 || py < 2 || px > reef.w - 3 || py > reef.h - 4) continue;
    const score = dist[i] - Math.abs(distPearl[i] - 6) * 2;
    if (score > bestScore) { bestScore = score; park = i; }
  }
  game.player.cell = park;
  game.player.x = cellX(reef, park);
  game.player.y = cellY(reef, park);
  game.player.angle = -0.5;
  markVisited(park);
  // Bring the wildlife into frame, spread around the turtle.
  const distPark = walkDistances(reef, park);
  const near = [];
  for (let i = 0; i < distPark.length; i++) {
    if (distPark[i] >= 3 && distPark[i] <= 8 && i !== pearl) near.push(i);
  }
  near.sort((a, b) => hashSeed(a, 'shot') - hashSeed(b, 'shot'));
  const chosen = [];
  game.enemies.forEach((e) => {
    const cell = near.find((c) => cellY(reef, c) < reef.h - 2 && cellX(reef, c) < reef.w - 1 &&
      chosen.every((o) => Math.abs(cellX(reef, c) - cellX(reef, o)) +
        Math.abs(cellY(reef, c) - cellY(reef, o)) >= 3)) ?? e.cell;
    chosen.push(cell);
    e.cell = cell;
    e.x = cellX(reef, cell); e.y = cellY(reef, cell);
    e.angle = Math.atan2(game.player.y - e.y, game.player.x - e.x);
  });
  say('Two pearls in hand — ride a ➤ current to the third! 🦪', 9999);
  game.mode = kind === 'help' ? 'help' : 'play';
  if (kind === 'help') game.helpFrom = 'play';
}

// ---------- boot + main loop ----------

if (shot) stageShot(shot);
else { loadLevel(0, { keepScore: false }); game.mode = 'title'; }
canvas.focus();

let last = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, t - last);
  last = t;
  update(dt, t);
  draw(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
