// Reef generation and route-finding for Tidebound.
//
// A reef is a rectangular cell maze (walls as a bitmask per cell) with three
// twists layered on top:
//   * currents  — arrow tiles that carry the turtle one extra cell (and chain);
//   * tide gates — barred passages on braided shortcut loops that open and
//     close on the tide cycle (the carved tree always stays passable, so a
//     closed gate can delay you but never strand you);
//   * pearls     — three of them; the great clam at the exit opens only with all 3.
//
// Solvability is verified with a BFS over the *real* movement rules (currents
// included, gates assumed open since they reopen every cycle) before a reef is
// handed to the player. The same BFS gives click-to-swim paths and the par
// step count (optimal route collecting all pearls, via a cell x pearl-mask BFS).

import { makeRng, hashSeed } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'west' },
];

export const LEVELS = [
  { name: 'Shallows',        w: 15, h: 11, sharks: 1, eels: 1, jellies: 1, urchins: 4, currents: 5,  gates: 2, parTime: 75 },
  { name: 'Kelp Garden',     w: 17, h: 11, sharks: 1, eels: 1, jellies: 2, urchins: 5, currents: 6,  gates: 2, parTime: 90 },
  { name: 'Coral Cathedral', w: 19, h: 13, sharks: 2, eels: 1, jellies: 2, urchins: 6, currents: 8,  gates: 3, parTime: 110 },
  { name: 'The Sunken Arch', w: 21, h: 13, sharks: 2, eels: 2, jellies: 2, urchins: 7, currents: 9,  gates: 3, parTime: 125 },
  { name: 'Anemone Deep',    w: 23, h: 15, sharks: 2, eels: 2, jellies: 3, urchins: 8, currents: 11, gates: 4, parTime: 145 },
  { name: 'Heart of the Reef', w: 25, h: 15, sharks: 3, eels: 2, jellies: 3, urchins: 9, currents: 12, gates: 4, parTime: 165 },
];

export const idx = (reef, x, y) => y * reef.w + x;
export const cellX = (reef, i) => i % reef.w;
export const cellY = (reef, i) => Math.floor(i / reef.w);
const inBounds = (reef, x, y) => x >= 0 && y >= 0 && x < reef.w && y < reef.h;

// Is the passage from cell i in direction d open right now?
// gateOpen: null = treat gates as open (planning / solvability), else boolean.
export function passageOpen(reef, i, d, gateOpen = null) {
  if (reef.walls[i] & DIRS[d].bit) return false;
  const gate = reef.gateOn.get(`${i}:${d}`);
  if (gate !== undefined && gateOpen === false) return false;
  return true;
}

// One swim action: step in direction d, then let any current tiles carry the
// turtle onward (chaining, at most 6 pushes, stopping at walls/closed gates).
// Returns the list of cells entered (empty if the first step is blocked).
export function swimStep(reef, from, d, gateOpen = null) {
  const entered = [];
  let cur = from;
  let dir = d;
  for (let hop = 0; hop < 7; hop++) {
    if (!passageOpen(reef, cur, dir, gateOpen)) break;
    const nx = cellX(reef, cur) + DIRS[dir].dx;
    const ny = cellY(reef, cur) + DIRS[dir].dy;
    if (!inBounds(reef, nx, ny)) break;
    cur = idx(reef, nx, ny);
    entered.push(cur);
    const current = reef.currents.get(cur);
    if (current === undefined) break;
    dir = current; // the current takes over for the next hop
  }
  return entered;
}

// BFS over swim actions. Returns Map cell -> {from, dir, via:[cells]} or nulls.
export function bfsActions(reef, start, gateOpen = null) {
  const prev = new Map([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (let d = 0; d < 4; d++) {
      const via = swimStep(reef, cur, d, gateOpen);
      if (!via.length) continue;
      const dest = via[via.length - 1];
      if (!prev.has(dest)) {
        prev.set(dest, { from: cur, dir: d, via });
        queue.push(dest);
      }
    }
  }
  return prev;
}

// Action list (directions) from start to goal under the real swim rules.
export function routeTo(reef, start, goal, gateOpen = null) {
  if (start === goal) return [];
  const prev = bfsActions(reef, start, gateOpen);
  if (!prev.has(goal)) return null;
  const dirs = [];
  for (let cur = goal; cur !== start;) {
    const step = prev.get(cur);
    dirs.push(step.dir);
    cur = step.from;
  }
  return dirs.reverse();
}

// Plain walking distances (no currents) — used for placement spread.
export function walkDistances(reef, start) {
  const dist = new Array(reef.w * reef.h).fill(-1);
  dist[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (let d = 0; d < 4; d++) {
      if (reef.walls[cur] & DIRS[d].bit) continue;
      const nx = cellX(reef, cur) + DIRS[d].dx;
      const ny = cellY(reef, cur) + DIRS[d].dy;
      if (!inBounds(reef, nx, ny)) continue;
      const n = idx(reef, nx, ny);
      if (dist[n] === -1) { dist[n] = dist[cur] + 1; queue.push(n); }
    }
  }
  return dist;
}

// Optimal action count: start -> all 3 pearls (any order) -> clam.
// BFS over (cell, collected-mask); currents can collect a pearl mid-carry.
export function parSteps(reef) {
  const pearlBit = new Map(reef.pearls.map((p, i) => [p, 1 << i]));
  const startMask = pearlBit.get(reef.start) || 0;
  const seen = new Set([reef.start * 8 + startMask]);
  let frontier = [{ cell: reef.start, mask: startMask }];
  for (let steps = 0; frontier.length; steps++) {
    const next = [];
    for (const { cell, mask } of frontier) {
      if (cell === reef.exit && mask === 7) return steps;
      for (let d = 0; d < 4; d++) {
        const via = swimStep(reef, cell, d, null);
        if (!via.length) continue;
        let m = mask;
        for (const c of via) m |= pearlBit.get(c) || 0;
        const dest = via[via.length - 1];
        const key = dest * 8 + m;
        if (!seen.has(key)) { seen.add(key); next.push({ cell: dest, mask: m }); }
      }
    }
    frontier = next;
  }
  return -1; // unreachable — generation rejects such reefs
}

function carveMaze(rng, w, h) {
  const walls = new Array(w * h).fill(15);
  const visited = new Array(w * h).fill(false);
  const stack = [0];
  visited[0] = true;
  const treeEdges = new Set();
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % w, cy = Math.floor(cur / w);
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS[d].dx, ny = cy + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!visited[ny * w + nx]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = rng.pick(options);
    const n = (cy + DIRS[d].dy) * w + (cx + DIRS[d].dx);
    walls[cur] &= ~DIRS[d].bit;
    walls[n] &= ~DIRS[d].opp;
    treeEdges.add(`${Math.min(cur, n)}:${Math.max(cur, n)}`);
    visited[n] = true;
    stack.push(n);
  }
  // Braid: knock through some extra walls so the reef has loops to flee through.
  // Those loop edges are where tide gates may sit (closing one never strands you).
  const loopEdges = [];
  const braidTries = Math.floor(w * h * 0.55);
  for (let t = 0; t < braidTries; t++) {
    const x = rng.int(w), y = rng.int(h), d = rng.int(4);
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const a = y * w + x, b = ny * w + nx;
    if (!(walls[a] & DIRS[d].bit)) continue;
    walls[a] &= ~DIRS[d].bit;
    walls[b] &= ~DIRS[d].opp;
    loopEdges.push([a, b, d]);
  }
  return { walls, loopEdges };
}

export function generateReef(seed, levelIndex) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(hashSeed(seed, 'reef', levelIndex));
  const { w, h } = spec;
  const { walls, loopEdges } = carveMaze(rng, w, h);
  const reef = {
    level: levelIndex, spec, w, h, walls,
    start: idx({ w }, 0, h - 1),
    exit: idx({ w }, w - 1, 0),
    pearls: [], currents: new Map(), gates: [], gateOn: new Map(),
    urchins: new Set(), pickups: new Map(), spawns: [],
  };
  const distStart = walkDistances(reef, reef.start);

  // Pearls: far from the start and spread away from each other (greedy max-min).
  const anchorDists = [distStart, walkDistances(reef, reef.exit)];
  for (let p = 0; p < 3; p++) {
    let best = -1, bestScore = -1;
    for (let i = 0; i < w * h; i++) {
      if (i === reef.start || i === reef.exit || reef.pearls.includes(i)) continue;
      if (distStart[i] < Math.floor((w + h) / 3)) continue;
      let nearest = Infinity;
      for (const dist of anchorDists) {
        if (dist[i] >= 0) nearest = Math.min(nearest, dist[i]);
      }
      const score = nearest + rng.next() * 3;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    reef.pearls.push(best);
    anchorDists.push(walkDistances(reef, best));
  }

  // Tide gates on braided loop edges only.
  rng.shuffle(loopEdges);
  for (const [a, b, d] of loopEdges) {
    if (reef.gates.length >= spec.gates) break;
    if (a === reef.start || b === reef.start || a === reef.exit || b === reef.exit) continue;
    const gate = { a, b, dir: d, phase: rng.next() };
    reef.gates.push(gate);
    reef.gateOn.set(`${a}:${d}`, gate);
    reef.gateOn.set(`${b}:${(d + 2) % 4}`, gate);
  }

  // Currents: arrow tiles on through-corridors, pointing along an open passage.
  // Added one at a time; a current is kept only if every pearl and the clam
  // stay reachable under the real swim rules (a current must never trap you).
  const currentCandidates = [];
  for (let i = 0; i < w * h; i++) {
    if (i === reef.start || i === reef.exit || reef.pearls.includes(i)) continue;
    if (distStart[i] < 3) continue;
    const open = [0, 1, 2, 3].filter((d) => !(walls[i] & DIRS[d].bit));
    if (open.length >= 2) currentCandidates.push([i, open]);
  }
  rng.shuffle(currentCandidates);
  for (const [cell, open] of currentCandidates) {
    if (reef.currents.size >= spec.currents) break;
    reef.currents.set(cell, rng.pick(open));
    const reach = bfsActions(reef, reef.start, null);
    const ok = reef.pearls.every((p) => reach.has(p) || [...reach.values()].some((s) => s && s.via.includes(p)))
      && reach.has(reef.exit) && parSteps(reef) > 0;
    if (!ok) reef.currents.delete(cell);
  }

  // Urchins: spiky hazards away from the start, never on a pearl/current/exit.
  const urchinCandidates = [];
  for (let i = 0; i < w * h; i++) {
    if (i === reef.start || i === reef.exit || reef.pearls.includes(i)) continue;
    if (reef.currents.has(i) || distStart[i] < 5) continue;
    urchinCandidates.push(i);
  }
  rng.shuffle(urchinCandidates);
  for (const cell of urchinCandidates.slice(0, spec.urchins)) reef.urchins.add(cell);

  // Pickups: a bubble shield and a starfish (extra heart / points).
  const free = urchinCandidates.filter((i) => !reef.urchins.has(i));
  if (free.length > 1) reef.pickups.set(free[0], 'shield');
  if (free.length > 2) reef.pickups.set(free[1], 'starfish');

  // Enemy spawns: far from the start, spread out, not on hazards/pickups.
  const kinds = [
    ...Array(spec.sharks).fill('shark'),
    ...Array(spec.eels).fill('eel'),
    ...Array(spec.jellies).fill('jelly'),
  ];
  const spawnPool = [];
  for (let i = 0; i < w * h; i++) {
    if (distStart[i] < Math.floor((w + h) / 2)) continue;
    if (i === reef.exit || reef.pearls.includes(i) || reef.urchins.has(i)) continue;
    spawnPool.push(i);
  }
  rng.shuffle(spawnPool);
  for (const kind of kinds) {
    const cell = spawnPool.find((c) => reef.spawns.every((s) => {
      const dx = cellX(reef, c) - cellX(reef, s.cell);
      const dy = cellY(reef, c) - cellY(reef, s.cell);
      return dx * dx + dy * dy >= 9;
    })) ?? spawnPool[0];
    if (cell !== undefined) reef.spawns.push({ kind, cell });
  }

  reef.par = parSteps(reef);
  return reef;
}

// Full audit used by the mass solvability test (and safe to call anywhere).
export function auditReef(reef) {
  const problems = [];
  if (reef.pearls.length !== 3) problems.push(`pearls=${reef.pearls.length}`);
  if (new Set(reef.pearls).size !== 3) problems.push('duplicate pearl');
  if (reef.par <= 0) problems.push(`par=${reef.par}`);
  const reach = bfsActions(reef, reef.start, null);
  if (!reach.has(reef.exit)) problems.push('exit unreachable');
  for (const p of reef.pearls) {
    const viaCarry = [...reach.values()].some((s) => s && s.via.includes(p));
    if (!reach.has(p) && !viaCarry) problems.push(`pearl ${p} unreachable`);
  }
  // Walls must be symmetric; currents must point through an open passage;
  // gates must sit on open loop edges; nothing overlaps the start/exit.
  for (let y = 0; y < reef.h; y++) for (let x = 0; x < reef.w; x++) {
    const i = idx(reef, x, y);
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inBounds(reef, nx, ny)) {
        if (!(reef.walls[i] & DIRS[d].bit)) problems.push(`border open at ${i}`);
        continue;
      }
      const n = idx(reef, nx, ny);
      const a = Boolean(reef.walls[i] & DIRS[d].bit);
      const b = Boolean(reef.walls[n] & DIRS[d].opp);
      if (a !== b) problems.push(`asymmetric wall ${i}:${d}`);
    }
  }
  for (const [cell, d] of reef.currents) {
    if (reef.walls[cell] & DIRS[d].bit) problems.push(`current ${cell} points at wall`);
    if (cell === reef.start || cell === reef.exit) problems.push('current on start/exit');
  }
  for (const gate of reef.gates) {
    if (reef.walls[gate.a] & DIRS[gate.dir].bit) problems.push('gate on walled edge');
  }
  for (const u of reef.urchins) {
    if (u === reef.start || u === reef.exit || reef.pearls.includes(u)) problems.push('urchin overlap');
  }
  if (reef.spawns.length !== reef.spec.sharks + reef.spec.eels + reef.spec.jellies) {
    problems.push(`spawns=${reef.spawns.length}`);
  }
  return problems;
}
