'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d'), T = 60;
// . floor  # obstacle  C chemical  S start  E exit  1/2 switches
const LEVELS = [{
  name: 'Level 1: Initial Containment', time: 90, supplies: Infinity,
  goal: 'Lay a cyan route from the start (S) to the exit around the spill, then walk the worker along it.',
  map: ['S.........', '..#.......', '..#..CC...', '.....CCC..', '..##.CC...', '..........', '.......#.E']
}, {
  name: 'Level 2: Hazardous Facility', time: 120, supplies: 39,
  goal: 'Branch your route to switches 1 and 2, walk over both, then reach the exit. Removed tiles are not refunded.',
  map: ['S...#....C...1', '.#..#.CC.C.#..', '.#....CC...#..', '.###.....#....', '....C..#.#.CC.',
        'CC..C..#...CC.', '....C.....#...', '.2#...CC..#.#.', '......CC.....E']
}];

let state = 'start', level = 0, grid, cols, rows, route, player, flipped, left, time, score, bank = 0, audio;
const key = (x, y) => x + ',' + y;
const tile = (x, y) => (grid[y] && grid[y][x]) || '#';
const safe = (x, y) => tile(x, y) !== '#' && tile(x, y) !== 'C';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function beep(f, d = .1, type = 'square') {
  try {
    audio = audio || new AudioContext();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d);
  } catch (e) { /* sound is optional */ }
}
const say = m => { $('msg').textContent = m; };

/* ---------- Levels and states ---------- */
function load(i) {
  level = i;
  const L = LEVELS[i];
  grid = L.map; rows = grid.length; cols = grid[0].length;
  canvas.width = cols * T; canvas.height = rows * T;
  player = { x: 0, y: 0, px: 0, py: 0 };
  route = new Set([key(0, 0)]); flipped = new Set();
  left = L.supplies; time = L.time; score = bank;
  $('level').textContent = L.name; $('goal').textContent = L.goal;
  say(i ? 'Plan first: supplies are limited.' : 'Tutorial: click the tile beside S, then keep extending toward the exit.');
  state = 'play'; $('overlay').className = 'hidden'; hud();
}
function overlay(title, text, button, again) {
  $('title').textContent = title; $('text').textContent = text; $('go').textContent = button;
  $('again').hidden = !again; $('overlay').className = ''; $('go').focus();
}
function end(won, why) {
  if (!won) {
    state = 'over'; beep(100, .6, 'sawtooth'); hud();
    return overlay('Game over', `${why}\nScore: ${score}`, 'Restart level');
  }
  score += (level ? 1000 + left * 50 : 500) + Math.ceil(time) * 10;
  beep(520, .2); beep(780, .4);
  if (level === 0) {
    state = 'complete'; bank = score; hud();
    overlay('Level 1 complete', `Worker evacuated. Score: ${score}\n\nNext: activate two switches and manage limited route supplies.`, 'Start level 2', true);
  } else {
    state = 'victory'; hud();
    overlay('Facility secured', `You won. Final score: ${score}`, 'Play again', true);
  }
}
function pause() {
  if (state === 'play') { state = 'pause'; overlay('Paused', 'The timer is stopped.', 'Resume', true); }
  else if (state === 'pause') resume();
}
function resume() { state = 'play'; $('overlay').className = 'hidden'; }

/* ---------- Route building and validation ---------- */
function reachable() {
  const seen = new Set([key(0, 0)]), queue = [[0, 0]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const k = key(x + dx, y + dy);
      if (route.has(k) && !seen.has(k)) { seen.add(k); queue.push([x + dx, y + dy]); }
    }
  }
  return seen;
}
function complete() {
  const seen = reachable();
  return grid.every((row, y) => [...row].every((c, x) => !'E12'.includes(c) || seen.has(key(x, y))));
}
function reject(m) { say(m); score = Math.max(0, score - 20); beep(130, .2); hud(); }
function select(x, y) {
  if (state !== 'play') return;
  const k = key(x, y);
  if (route.has(k)) {
    if (k === key(0, 0) || k === key(player.x, player.y)) return;
    route.delete(k); say('Route tile removed.'); beep(250);
  } else {
    if (tile(x, y) === 'C') return reject('Contaminated. A route cannot cross chemicals.');
    if (!safe(x, y)) return reject('That tile is blocked.');
    if (!DIRS.some(([dx, dy]) => route.has(key(x + dx, y + dy)))) return reject('Extend from a tile next to your route.');
    if (left <= 0) return reject('No route supplies left.');
    route.add(k); left--; beep(440 + route.size * 8);
    say(complete() ? 'Route complete. Walk it with WASD or arrows.' : 'Route tile placed.');
  }
  hud();
  if (left <= 0 && !complete()) end(false, 'Route supplies ran out before the route was complete.');
}

/* ---------- Movement, collisions and switches ---------- */
function move(dx, dy) {
  if (state !== 'play') return;
  const x = player.x + dx, y = player.y + dy, c = tile(x, y);
  if (c === '#') return say('Blocked.');
  if (c === 'C') { player.x = x; player.y = y; return end(false, 'The worker entered a contaminated area.'); }
  if (!route.has(key(x, y))) return say('Lay the route there before walking on it.');
  player.x = x; player.y = y; beep(200, .05);
  if ((c === '1' || c === '2') && !flipped.has(c)) {
    flipped.add(c); score += 100; beep(660, .25, 'triangle');
    say(flipped.size === 2 ? 'Both switches on. The exit is unlocked.' : `Switch ${c} activated.`);
  }
  if (c === 'E') {
    if (level === 1 && flipped.size < 2) say('Exit locked. Activate both switches.');
    else if (complete()) return end(true);
    else say('The route is broken. Reconnect it, then step back onto the exit.');
  }
  hud();
}
function hud() {
  $('score').textContent = score;
  $('time').textContent = Math.ceil(time) + 's';
  $('res').textContent = left === Infinity ? 'Unlimited' : left;
  $('status').textContent = state === 'over' ? 'Failed' : state === 'victory' || state === 'complete' ? 'Evacuated'
    : level && flipped.size < 2 ? `Exit locked ${flipped.size}/2` : complete() ? 'Route safe' : 'Route incomplete';
}

/* ---------- Rendering ---------- */
function circle(x, y, r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}
function box(x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
function label(s, x, y, color = '#111') {
  ctx.fillStyle = color; ctx.font = 'bold 20px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function draw(now) {
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const c = grid[y][x], X = x * T, Y = y * T, mx = X + T / 2, my = Y + T / 2;
    box(X, Y, T, T, '#0c1220'); box(X + 1, Y + 1, T - 2, T - 2, '#27314a');
    if (c === '#') {
      box(X + 4, Y + 4, T - 8, T - 8, '#6b7280');
      for (let i = 0; i < 4; i++) box(X + 8 + i * 12, Y + 8, 6, 8, '#ffd23f');
      label('✕', mx, my + 6);
    }
    if (c === 'C') {
      box(X + 1, Y + 1, T - 2, T - 2, '#1f4a24');
      const w = Math.sin(now / 350 + x * 2 + y) * 3;
      circle(mx, my, 24 + w, '#4cff4c'); circle(mx - 7, my + 5, 13 - w, '#d8ff3a');
      circle(mx + 10, my - 9 - w, 5, '#f4ffb0');
    }
    if (route.has(key(x, y))) {
      box(X + 5, Y + 5, T - 10, T - 10, '#35e6ff55');
      ctx.strokeStyle = '#35e6ff'; ctx.lineWidth = 3; ctx.strokeRect(X + 5, Y + 5, T - 10, T - 10);
      circle(mx, my, 4 + Math.sin(now / 200 - x - y), '#35e6ff');
    }
    if (c === 'S') label('S', mx, my, '#fff');
    if (c === 'E') {
      const open = level === 0 || flipped.size === 2;
      box(X + 8, Y + 8, T - 16, T - 16, open ? '#1fbf75' : '#e5484d');
      label(open ? 'EXIT' : 'LOCK', mx, my, '#fff');
    }
    if (c === '1' || c === '2') {
      circle(mx, my, 18, flipped.has(c) ? '#35e6ff' : Math.sin(now / 250) > 0 ? '#ff8a1f' : '#c96a10');
      label(c, mx, my);
    }
  }
  // worker: suit, helmet, visor
  player.px += (player.x * T - player.px) * .3; player.py += (player.y * T - player.py) * .3;
  const x = player.px + T / 2, y = player.py + T / 2;
  box(x - 13, y, 26, 20, '#ff8a1f'); box(x - 13, y + 8, 26, 4, '#fff');
  circle(x, y - 7, 13, '#ffd23f'); box(x - 8, y - 9, 16, 7, '#123');
}

/* ---------- Input and loop ---------- */
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect(), b = canvas.clientLeft || 0;
  select(Math.floor((e.clientX - r.left - b) / (r.width - 2 * b) * cols), Math.floor((e.clientY - r.top - b) / (r.height - 2 * b) * rows));
});
const KEYS = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (KEYS[k]) { e.preventDefault(); move(...KEYS[k]); }
  else if (k === 'escape') pause();
  else if (k === 'r' && state !== 'start') load(level);
});
$('pad').addEventListener('click', e => { if (e.target.dataset.d) move(...e.target.dataset.d.split(',').map(Number)); });
$('pause').addEventListener('click', pause);
$('restart').addEventListener('click', () => { if (state !== 'start') load(level); });
$('again').addEventListener('click', () => load(level));
$('go').addEventListener('click', () => {
  if (state === 'pause') return resume();
  if (state === 'over') return load(level);
  if (state === 'complete') return load(1);
  bank = 0; load(0);
});

let last = 0;
function loop(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (state === 'play') {
    time = Math.max(0, time - dt);
    if (time === 0) end(false, 'Time ran out.'); else hud();
  }
  draw(now);
  requestAnimationFrame(loop);
}
load(0);
state = 'start';
overlay('Chemical Spill', 'A spill has hit the facility.\n\n1. Click tiles next to the start to build a cyan route to the exit.\n2. Walk the worker along it with WASD or arrows.\n\nNever step into the green chemicals.', 'Start level 1');
requestAnimationFrame(loop);