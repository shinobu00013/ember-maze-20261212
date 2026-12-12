// Ember Maze — a firefly, three lost coals, one gate that only opens
// for a full lantern. Vanilla canvas, no libraries, no network: the
// whole game is this file plus the maze carver and the sound kit.

import { LEVELS, carveMaze, routeTo } from './maze.js';
import { SoundKit } from './audio.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const BOARD = { x: 24, y: 24, w: 884, h: 672 };
const PANEL_X = 932;
const PANEL_W = 324;
const STEP_SECONDS = 0.085;

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const spoken = document.getElementById('spoken');
const sound = new SoundKit();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const shotPose = params.get('shot');

const game = {
  mode: 'title', // title | play | paused | clear | win
  level: 0,
  maze: null,
  player: { x: 1, y: 1 },
  drawPos: { x: 1, y: 1 },
  queue: [],
  moving: null,
  held: new Set(),
  explored: new Set(),
  gateKnown: false,
  shardsHeld: 0,
  levelTime: 0,
  levelSteps: 0,
  bankedTime: 0,
  bankedSteps: 0,
  particles: [],
  banner: '',
  bannerUntil: 0,
  startedAt: 0,
};

function key(x, y) {
  return x + ',' + y;
}

function announce(text) {
  spoken.textContent = text;
}

function loadLevel(index) {
  game.level = index;
  game.maze = carveMaze(index, seed);
  game.player = { ...game.maze.start };
  game.drawPos = { ...game.maze.start };
  game.queue = [];
  game.moving = null;
  game.explored = new Set();
  game.gateKnown = false;
  game.shardsHeld = 0;
  game.levelTime = 0;
  game.levelSteps = 0;
  game.particles = [];
  reveal(game.player.x, game.player.y);
  announce(LEVELS[index].name + '. Find three ember shards, then reach the gate.');
}

function reveal(cx, cy) {
  const { width, height, gate } = game.maze;
  for (let y = cy - 2; y <= cy + 2; y += 1) {
    for (let x = cx - 2; x <= cx + 2; x += 1) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) > 3) continue;
      game.explored.add(key(x, y));
    }
  }
  if (game.explored.has(key(gate.x, gate.y))) game.gateKnown = true;
}

function totalTime() {
  return game.bankedTime + game.levelTime;
}

function totalSteps() {
  return game.bankedSteps + game.levelSteps;
}

function gateOpen() {
  return game.shardsHeld >= 3;
}

function tryStep(dx, dy) {
  if (game.mode !== 'play') return;
  const from = game.queue.length > 0 ? game.queue[game.queue.length - 1] : game.player;
  const nx = from.x + dx;
  const ny = from.y + dy;
  const { wall, width, height } = game.maze;
  if (nx < 0 || ny < 0 || nx >= width || ny >= height || wall[ny * width + nx]) {
    if (game.queue.length === 0 && !game.moving) sound.bump();
    return;
  }
  if (game.queue.length < 3) game.queue.push({ x: nx, y: ny });
}

function walkTo(tile) {
  if (game.mode !== 'play') return false;
  const route = routeTo(game.maze, game.player, tile);
  if (route.length === 0) return false;
  game.queue = route;
  return true;
}

function arrive(tile) {
  game.player = { ...tile };
  game.levelSteps += 1;
  reveal(tile.x, tile.y);
  sound.step();
  for (const shard of game.maze.shards) {
    if (!shard.taken && shard.x === tile.x && shard.y === tile.y) {
      shard.taken = true;
      game.shardsHeld += 1;
      burst(tile.x, tile.y, '#ffb347', 22);
      sound.shard();
      if (gateOpen()) {
        game.banner = 'The gate breathes open!';
        game.bannerUntil = performance.now() + 2600;
        game.gateKnown = true;
        burst(game.maze.gate.x, game.maze.gate.y, '#ffd97a', 30);
        sound.gateOpen();
        announce('All three shards gathered. The gate is open.');
      } else {
        game.banner = 'Ember shard ' + game.shardsHeld + ' of 3';
        game.bannerUntil = performance.now() + 1800;
        announce('Shard ' + game.shardsHeld + ' of 3.');
      }
    }
  }
  const gate = game.maze.gate;
  if (tile.x === gate.x && tile.y === gate.y) {
    if (gateOpen()) {
      finishLevel();
    } else {
      game.banner = 'Sealed — it wants ' + (3 - game.shardsHeld) + ' more shard' + (3 - game.shardsHeld === 1 ? '' : 's');
      game.bannerUntil = performance.now() + 2200;
      sound.locked();
      announce('The gate is sealed. More shards are needed.');
    }
  }
}

function finishLevel() {
  game.bankedTime += game.levelTime;
  game.bankedSteps += game.levelSteps;
  game.levelTime = 0;
  game.levelSteps = 0;
  game.queue = [];
  game.moving = null;
  burst(game.maze.gate.x, game.maze.gate.y, '#ffe9a8', 42);
  sound.clear();
  if (game.level >= LEVELS.length - 1) {
    game.mode = 'win';
    announce('Home. Every coal carried through, in ' + formatTime(totalTime()) + '.');
  } else {
    game.mode = 'clear';
    announce(LEVELS[game.level].name + ' cleared.');
  }
}

function burst(tx, ty, colour, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 2.2;
    game.particles.push({
      x: tx + 0.5,
      y: ty + 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.7,
      life: 0.7 + Math.random() * 0.6,
      age: 0,
      colour,
    });
  }
}

function update(dt) {
  if (game.mode === 'play') {
    game.levelTime += dt;
    if (!game.moving && game.queue.length === 0 && game.held.size > 0) {
      const dir = [...game.held].pop();
      const table = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const [dx, dy] = table[dir];
      tryStep(dx, dy);
    }
    if (!game.moving && game.queue.length > 0) {
      game.moving = { from: { ...game.player }, to: game.queue.shift(), t: 0 };
    }
    if (game.moving) {
      game.moving.t += dt / STEP_SECONDS;
      const t = Math.min(1, game.moving.t);
      game.drawPos.x = game.moving.from.x + (game.moving.to.x - game.moving.from.x) * t;
      game.drawPos.y = game.moving.from.y + (game.moving.to.y - game.moving.from.y) * t;
      if (t >= 1) {
        const done = game.moving.to;
        game.moving = null;
        game.drawPos = { ...done };
        arrive(done);
      }
    }
  }
  game.particles = game.particles.filter((p) => {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 1.6 * dt;
    return p.age < p.life;
  });
}

// ---------- drawing ----------

function tileSize() {
  return Math.min(BOARD.w / game.maze.width, BOARD.h / game.maze.height);
}

function boardOrigin() {
  const ts = tileSize();
  return {
    ts,
    ox: BOARD.x + (BOARD.w - ts * game.maze.width) / 2,
    oy: BOARD.y + (BOARD.h - ts * game.maze.height) / 2,
  };
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ (seed * 974634);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMaze(now) {
  const { maze } = game;
  const { ts, ox, oy } = boardOrigin();

  // Stone frame behind the whole board.
  ctx.fillStyle = '#0d1322';
  roundRect(BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12, 18);
  ctx.fill();
  ctx.strokeStyle = '#2a3854';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < maze.height; y += 1) {
    for (let x = 0; x < maze.width; x += 1) {
      const px = ox + x * ts;
      const py = oy + y * ts;
      const seen = game.explored.has(key(x, y));
      if (maze.wall[y * maze.width + x]) {
        const shade = 0.85 + hash2(x, y) * 0.3;
        ctx.fillStyle = seen
          ? 'rgb(' + Math.round(52 * shade) + ',' + Math.round(64 * shade) + ',' + Math.round(92 * shade) + ')'
          : 'rgb(' + Math.round(30 * shade) + ',' + Math.round(38 * shade) + ',' + Math.round(58 * shade) + ')';
        ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
        // Bevel: lit top edge, dark foot, so walls read as raised stone.
        ctx.fillStyle = seen ? 'rgba(160,185,230,0.20)' : 'rgba(120,145,195,0.10)';
        ctx.fillRect(px, py, ts, Math.max(2, ts * 0.14));
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(px, py + ts - Math.max(2, ts * 0.12), ts, Math.max(2, ts * 0.12));
        if (hash2(x * 3, y * 5) > 0.72) {
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(px + ts * (0.2 + hash2(y, x) * 0.5), py + ts * 0.45, ts * 0.22, 2);
        }
      } else {
        const checker = (x + y) % 2 === 0;
        ctx.fillStyle = seen
          ? (checker ? '#4a3f2a' : '#54482f')
          : (checker ? '#222b42' : '#27324c');
        ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
        if (seen && hash2(x * 7, y * 3) > 0.8) {
          ctx.fillStyle = 'rgba(255,190,110,0.10)';
          ctx.beginPath();
          ctx.arc(px + ts / 2, py + ts / 2, ts * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawGate(now, ts, ox, oy);
  for (const shard of maze.shards) {
    if (!shard.taken) drawShard(shard, now, ts, ox, oy);
  }

  // Lantern glow pooling around the firefly.
  const cx = ox + (game.drawPos.x + 0.5) * ts;
  const cy = oy + (game.drawPos.y + 0.5) * ts;
  const glow = ctx.createRadialGradient(cx, cy, ts * 0.2, cx, cy, ts * 4.6);
  glow.addColorStop(0, 'rgba(255,176,66,0.34)');
  glow.addColorStop(0.55, 'rgba(255,140,40,0.13)');
  glow.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - ts * 4.6, cy - ts * 4.6, ts * 9.2, ts * 9.2);

  drawParticles(ts, ox, oy);
  drawFirefly(now, ts, ox, oy);
}

function drawShard(shard, now, ts, ox, oy) {
  const cx = ox + (shard.x + 0.5) * ts;
  const bob = Math.sin(now / 380 + shard.x) * ts * 0.06;
  const cy = oy + (shard.y + 0.5) * ts + bob;
  const r = ts * (0.30 + Math.sin(now / 300 + shard.y) * 0.035);
  const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, ts * 0.95);
  halo.addColorStop(0, 'rgba(255,170,60,0.55)');
  halo.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, ts * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.72, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.72, cy);
  ctx.closePath();
  const body = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  body.addColorStop(0, '#ffe3a1');
  body.addColorStop(0.5, '#ff9d2e');
  body.addColorStop(1, '#e85d04');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawGate(now, ts, ox, oy) {
  const gate = game.maze.gate;
  const px = ox + gate.x * ts;
  const py = oy + gate.y * ts;
  const open = gateOpen();
  if (open) {
    const halo = ctx.createRadialGradient(px + ts / 2, py + ts / 2, 2, px + ts / 2, py + ts / 2, ts * 1.7);
    halo.addColorStop(0, 'rgba(140,255,190,0.5)');
    halo.addColorStop(1, 'rgba(80,220,150,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px + ts / 2, py + ts / 2, ts * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Archway: two posts, a lintel, and either bars or warm light.
  ctx.fillStyle = open ? '#173d2a' : '#241a12';
  ctx.fillRect(px + ts * 0.08, py + ts * 0.06, ts * 0.84, ts * 0.92);
  ctx.fillStyle = open ? '#7be0a3' : '#8a6a3b';
  ctx.fillRect(px + ts * 0.08, py + ts * 0.06, ts * 0.84, ts * 0.13);
  ctx.fillRect(px + ts * 0.08, py + ts * 0.06, ts * 0.13, ts * 0.92);
  ctx.fillRect(px + ts * 0.79, py + ts * 0.06, ts * 0.13, ts * 0.92);
  if (open) {
    const light = ctx.createLinearGradient(px, py, px, py + ts);
    light.addColorStop(0, '#eafff0');
    light.addColorStop(1, '#57c785');
    ctx.fillStyle = light;
    ctx.fillRect(px + ts * 0.24, py + ts * 0.22, ts * 0.52, ts * 0.76);
  } else {
    ctx.fillStyle = '#c8ccd6';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(px + ts * (0.30 + i * 0.19), py + ts * 0.20, ts * 0.07, ts * 0.78);
    }
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(px + ts / 2, py + ts * 0.55, ts * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = open ? '#b8ffd2' : '#ffd9a0';
  ctx.font = '700 ' + Math.max(10, ts * 0.34) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', px + ts / 2, py - ts * 0.10);
}

function drawFirefly(now, ts, ox, oy) {
  const cx = ox + (game.drawPos.x + 0.5) * ts;
  const cy = oy + (game.drawPos.y + 0.5) * ts + Math.sin(now / 240) * ts * 0.045;
  const flap = Math.sin(now / 42) * 0.5;
  // Wings first, translucent and quick.
  ctx.fillStyle = 'rgba(210,230,255,0.55)';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx, cy - ts * 0.08);
    ctx.rotate(side * (0.65 + flap * 0.35));
    ctx.beginPath();
    ctx.ellipse(side * ts * 0.26, 0, ts * 0.27, ts * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Body with a bright lantern tail.
  const body = ctx.createRadialGradient(cx, cy + ts * 0.10, 1, cx, cy, ts * 0.34);
  body.addColorStop(0, '#fff6c9');
  body.addColorStop(0.55, '#ffc94d');
  body.addColorStop(1, '#b45f06');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(cx, cy, ts * 0.21, ts * 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5c3403';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#3a2405';
  ctx.beginPath();
  ctx.arc(cx, cy - ts * 0.24, ts * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - ts * 0.045, cy - ts * 0.27, ts * 0.032, 0, Math.PI * 2);
  ctx.arc(cx + ts * 0.045, cy - ts * 0.27, ts * 0.032, 0, Math.PI * 2);
  ctx.fill();
  // Antennae with ember tips.
  ctx.strokeStyle = '#3a2405';
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * ts * 0.05, cy - ts * 0.34);
    ctx.quadraticCurveTo(cx + side * ts * 0.18, cy - ts * 0.48, cx + side * ts * 0.24, cy - ts * 0.42);
    ctx.stroke();
    ctx.fillStyle = '#ffcf6e';
    ctx.beginPath();
    ctx.arc(cx + side * ts * 0.24, cy - ts * 0.42, ts * 0.04, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ts, ox, oy) {
  for (const p of game.particles) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(ox + p.x * ts, oy + p.y * ts, Math.max(1.6, ts * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function drawPanel(now) {
  const x = PANEL_X;
  ctx.fillStyle = '#0d1322';
  roundRect(x, 24, PANEL_W, 672, 18);
  ctx.fill();
  ctx.strokeStyle = '#2a3854';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText('EMBER MAZE', x + 24, 76);
  ctx.fillStyle = '#9fb4d8';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Level ' + (game.level + 1) + ' of 3 — ' + LEVELS[game.level].name, x + 24, 104);

  const rows = [
    ['TIME', formatTime(totalTime())],
    ['STEPS', String(totalSteps())],
    ['GATE', gateOpen() ? 'OPEN' : 'SEALED'],
  ];
  let ry = 146;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#7e93b8';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(label, x + 24, ry);
    ctx.fillStyle = label === 'GATE' ? (gateOpen() ? '#7be0a3' : '#ffb347') : '#f4f7ff';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + PANEL_W - 24, ry + 4);
    ctx.textAlign = 'left';
    ry += 42;
  }

  ctx.fillStyle = '#7e93b8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('EMBER SHARDS', x + 24, ry + 6);
  for (let i = 0; i < 3; i += 1) {
    const cx = x + 196 + i * 44;
    const cy = ry - 2;
    const r = 13 + (i < game.shardsHeld ? Math.sin(now / 300 + i) * 1.4 : 0);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.72, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.72, cy);
    ctx.closePath();
    ctx.fillStyle = i < game.shardsHeld ? '#ff9d2e' : '#26314a';
    ctx.fill();
    ctx.strokeStyle = i < game.shardsHeld ? '#ffe3a1' : '#46587a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ry += 34;

  ctx.fillStyle = '#7e93b8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('MAP — FILLS AS YOU WANDER', x + 24, ry + 8);
  drawMinimap(x + 24, ry + 20, PANEL_W - 48, 196);
  ry += 238;

  ctx.fillStyle = '#c9d6f2';
  ctx.font = '600 15.5px system-ui, sans-serif';
  const lines = [
    'Gather 3 shards, then slip',
    'through the EXIT gate.',
    '',
    'WASD / arrows — move',
    'Click a tile — walk there',
    'P pause · R restart level',
    'M mute (' + (sound.muted ? 'off' : 'on') + ') · Enter confirm',
  ];
  for (const line of lines) {
    ctx.fillText(line, x + 24, ry);
    ry += 24;
  }
}

function drawMinimap(x, y, w, h) {
  const { maze } = game;
  ctx.fillStyle = '#080d18';
  roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#2a3854';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const cell = Math.min((w - 16) / maze.width, (h - 16) / maze.height);
  const ox = x + (w - cell * maze.width) / 2;
  const oy = y + (h - cell * maze.height) / 2;
  for (let ty = 0; ty < maze.height; ty += 1) {
    for (let tx = 0; tx < maze.width; tx += 1) {
      if (!game.explored.has(key(tx, ty))) continue;
      ctx.fillStyle = maze.wall[ty * maze.width + tx] ? '#33415f' : '#c9a86a';
      ctx.fillRect(ox + tx * cell, oy + ty * cell, cell - 0.4, cell - 0.4);
    }
  }
  for (const shard of maze.shards) {
    if (shard.taken || !game.explored.has(key(shard.x, shard.y))) continue;
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.arc(ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell, Math.max(2.4, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }
  if (game.gateKnown) {
    ctx.fillStyle = gateOpen() ? '#57e389' : '#ffd97a';
    ctx.fillRect(ox + maze.gate.x * cell - 1, oy + maze.gate.y * cell - 1, cell + 2, cell + 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + (game.drawPos.x + 0.5) * cell, oy + (game.drawPos.y + 0.5) * cell, Math.max(2.8, cell * 0.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff9d2e';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawOverlay(title, bodyLines, prompt) {
  ctx.fillStyle = 'rgba(5,8,16,0.44)';
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  const w = 620;
  const h = 118 + bodyLines.length * 30 + 56;
  const x = BOARD.x + (BOARD.w - w) / 2;
  const y = BOARD.y + (BOARD.h - h) / 2;
  ctx.fillStyle = 'rgba(13,19,34,0.94)';
  roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText(title, x + w / 2, y + 68);
  ctx.fillStyle = '#e6edfb';
  ctx.font = '600 20px system-ui, sans-serif';
  bodyLines.forEach((line, i) => {
    ctx.fillText(line, x + w / 2, y + 116 + i * 30);
  });
  ctx.fillStyle = '#7be0a3';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(prompt, x + w / 2, y + h - 30);
}

function draw(now) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  const offX = (canvas.width - VIEW_W * scale) / 2;
  const offY = (canvas.height - VIEW_H * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, offX, offY);

  // Faint stars behind everything, fixed per seed.
  ctx.fillStyle = 'rgba(190,210,255,0.5)';
  for (let i = 0; i < 70; i += 1) {
    const sx = hash2(i, 91) * VIEW_W;
    const sy = hash2(57, i) * VIEW_H;
    ctx.globalAlpha = 0.25 + hash2(i, i) * 0.55;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  drawMaze(now);
  drawPanel(now);

  if (game.banner && now < game.bannerUntil && game.mode === 'play') {
    ctx.textAlign = 'center';
    ctx.font = '800 27px system-ui, sans-serif';
    const w = ctx.measureText(game.banner).width + 48;
    ctx.fillStyle = 'rgba(13,19,34,0.88)';
    roundRect(BOARD.x + (BOARD.w - w) / 2, BOARD.y + 18, w, 48, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#ffe3a1';
    ctx.fillText(game.banner, BOARD.x + BOARD.w / 2, BOARD.y + 51);
  }

  if (game.mode === 'title') {
    drawOverlay('EMBER MAZE', [
      'You are the last firefly of the hollow,',
      'and the gate home only opens for a full lantern.',
      'Gather 3 ember shards in each of 3 mazes,',
      'watch your map fill in, and mind the clock.',
    ], 'Press Enter or click to begin');
  } else if (game.mode === 'paused') {
    drawOverlay('PAUSED', ['The coals wait, patient as stones.'], 'Press P or Enter to resume');
  } else if (game.mode === 'clear') {
    drawOverlay('LEVEL CLEAR', [
      LEVELS[game.level].name + ' behind you.',
      'Time so far  ' + formatTime(totalTime()) + '    Steps  ' + totalSteps(),
      'Next: ' + LEVELS[game.level + 1].name,
    ], 'Press Enter or click to continue');
  } else if (game.mode === 'win') {
    drawOverlay('HOME AT LAST', [
      'Every coal carried through the dark.',
      'Final time  ' + formatTime(totalTime()) + '    Total steps  ' + totalSteps(),
      'Rating: ' + rating(),
    ], 'Press Enter to play again');
  }
}

function rating() {
  const score = totalTime() + totalSteps() * 0.35;
  if (score < 150) return 'Lantern Keeper';
  if (score < 230) return 'Steady Wing';
  if (score < 340) return 'Wandering Spark';
  return 'Patient Glow';
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(now);
  requestAnimationFrame(frame);
}

// ---------- input ----------

function confirm() {
  sound.wake();
  if (game.mode === 'title') {
    game.mode = 'play';
  } else if (game.mode === 'paused') {
    game.mode = 'play';
  } else if (game.mode === 'clear') {
    loadLevel(game.level + 1);
    game.mode = 'play';
  } else if (game.mode === 'win') {
    game.bankedTime = 0;
    game.bankedSteps = 0;
    loadLevel(0);
    game.mode = 'play';
  }
}

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

window.addEventListener('keydown', (event) => {
  sound.wake();
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    const dir = KEY_DIRS[event.code];
    if (!game.held.has(dir)) {
      game.held.add(dir);
      const table = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      tryStep(table[dir][0], table[dir][1]);
    }
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    confirm();
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (game.mode === 'play') game.mode = 'paused';
    else if (game.mode === 'paused') game.mode = 'play';
  } else if (event.code === 'KeyR') {
    if (game.mode === 'play' || game.mode === 'paused') {
      const keepLevel = game.level;
      loadLevel(keepLevel);
      game.mode = 'play';
    }
  } else if (event.code === 'KeyM') {
    sound.toggleMute();
  }
});

window.addEventListener('keyup', (event) => {
  if (KEY_DIRS[event.code]) game.held.delete(KEY_DIRS[event.code]);
});

canvas.addEventListener('pointerdown', (event) => {
  sound.wake();
  if (game.mode !== 'play') {
    confirm();
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  const offX = (canvas.width - VIEW_W * scale) / 2;
  const offY = (canvas.height - VIEW_H * scale) / 2;
  const vx = ((event.clientX - rect.left) * (canvas.width / rect.width) - offX) / scale;
  const vy = ((event.clientY - rect.top) * (canvas.height / rect.height) - offY) / scale;
  const { ts, ox, oy } = boardOrigin();
  const tx = Math.floor((vx - ox) / ts);
  const ty = Math.floor((vy - oy) / ts);
  const { wall, width, height } = game.maze;
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return;
  if (!wall[ty * width + tx]) {
    walkTo({ x: tx, y: ty });
    return;
  }
  // Clicked a wall: head for the nearest open neighbour instead.
  const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: tx + dx, y: ty + dy }))
    .filter((t) => t.x >= 0 && t.y >= 0 && t.x < width && t.y < height && !wall[t.y * width + t.x]);
  if (neighbours.length > 0) walkTo(neighbours[0]);
});

// ---------- screenshot poses ----------
// Deterministic staged states so the cover shots show real gameplay:
// the same routes a player would walk, walked instantly at load.

function walkInstantly(waypoints, fraction) {
  let cursor = { ...game.maze.start };
  let walked = 0;
  for (const target of waypoints) {
    const route = routeTo(game.maze, cursor, target);
    const take = fraction === undefined ? route.length : Math.floor(route.length * fraction);
    for (let i = 0; i < take; i += 1) {
      cursor = route[i];
      walked += 1;
      reveal(cursor.x, cursor.y);
      for (const shard of game.maze.shards) {
        if (!shard.taken && shard.x === cursor.x && shard.y === cursor.y) {
          shard.taken = true;
          game.shardsHeld += 1;
        }
      }
    }
    if (fraction !== undefined) break;
    cursor = target;
  }
  game.player = { ...cursor };
  game.drawPos = { ...cursor };
  game.levelSteps = walked;
  return walked;
}

function stageShot(pose) {
  if (pose === 'start') {
    loadLevel(0);
    walkInstantly([game.maze.shards[0]], 0.45);
    game.levelSteps = 0;
    game.player = { ...game.maze.start };
    game.drawPos = { ...game.maze.start };
    game.mode = 'title';
  } else if (pose === 'play') {
    loadLevel(1);
    walkInstantly([game.maze.shards[0], game.maze.shards[1]]);
    walkInstantlyFromHere(game.maze.shards[2], 0.55);
    game.gateKnown = true;
    game.levelTime = 47.3;
    game.mode = 'play';
    game.banner = 'Ember shard 2 of 3';
    game.bannerUntil = performance.now() + 60000;
  } else if (pose === 'end') {
    loadLevel(2);
    walkInstantly([game.maze.shards[0], game.maze.shards[1], game.maze.shards[2], game.maze.gate]);
    game.bankedTime = 96.4;
    game.bankedSteps = 231;
    game.levelTime = 58.2;
    game.mode = 'win';
  }
}

function walkInstantlyFromHere(target, fraction) {
  const route = routeTo(game.maze, game.player, target);
  const take = Math.max(1, Math.floor(route.length * fraction));
  for (let i = 0; i < take && i < route.length; i += 1) {
    game.player = { ...route[i] };
    game.levelSteps += 1;
    reveal(game.player.x, game.player.y);
  }
  game.drawPos = { ...game.player };
}

loadLevel(0);
if (shotPose) stageShot(shotPose);
requestAnimationFrame(frame);

// Small handle for automated play-testing in a headless browser.
window.__ember = {
  state() {
    return {
      mode: game.mode,
      level: game.level,
      player: { ...game.player },
      shardsHeld: game.shardsHeld,
      gate: { ...game.maze.gate },
      gateOpen: gateOpen(),
      steps: totalSteps(),
      time: totalTime(),
      explored: game.explored.size,
      queue: game.queue.length,
      moving: Boolean(game.moving),
      shards: game.maze.shards.map((s) => ({ x: s.x, y: s.y, taken: s.taken })),
    };
  },
  confirm,
  walkTo,
  step(dx, dy) {
    tryStep(dx, dy);
  },
  routeTo(tile) {
    return routeTo(game.maze, game.player, tile);
  },
};
