// Maze carving for Ember Maze.
//
// A level is a grid of stone tiles. Odd coordinates are rooms, even
// coordinates are the walls between them, and the outer ring is solid.
// Carving walks room to room knocking down the wall in between, which
// leaves exactly one route between any two rooms; afterwards a handful
// of extra walls come down so a wrong turn is a detour, not a dead end
// with no way back except retracing every step.

export function makeRng(seed) {
  // Small fast generator; the same seed always carves the same maze,
  // which keeps screenshot poses and replays identical run to run.
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LEVELS = [
  { name: 'First Hollow', cols: 9, rows: 7, loops: 5 },
  { name: 'Cold Galleries', cols: 12, rows: 9, loops: 8 },
  { name: 'The Deep Hearth', cols: 15, rows: 11, loops: 12 },
];

const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export function carveMaze(levelIndex, seed) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(seed * 7919 + levelIndex * 104729 + 13);
  const width = spec.cols * 2 + 1;
  const height = spec.rows * 2 + 1;
  const wall = new Uint8Array(width * height).fill(1);
  const at = (x, y) => y * width + x;

  // Depth-first carve from the top-left room.
  const seen = new Set(['0,0']);
  const stack = [{ cx: 0, cy: 0 }];
  wall[at(1, 1)] = 0;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.cx + d.dx;
      const ny = cur.cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= spec.cols || ny >= spec.rows) continue;
      if (seen.has(nx + ',' + ny)) continue;
      options.push({ nx, ny, dx: d.dx, dy: d.dy });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    wall[at(cur.cx * 2 + 1 + pick.dx, cur.cy * 2 + 1 + pick.dy)] = 0;
    wall[at(pick.nx * 2 + 1, pick.ny * 2 + 1)] = 0;
    seen.add(pick.nx + ',' + pick.ny);
    stack.push({ cx: pick.nx, cy: pick.ny });
  }

  // Knock a few extra holes so routes can loop.
  let opened = 0;
  let guard = 0;
  while (opened < spec.loops && guard < 400) {
    guard += 1;
    const x = 1 + Math.floor(rng() * (width - 2));
    const y = 1 + Math.floor(rng() * (height - 2));
    if (!wall[at(x, y)]) continue;
    const horizontal = !wall[at(x - 1, y)] && !wall[at(x + 1, y)] && wall[at(x, y - 1)] && wall[at(x, y + 1)];
    const vertical = !wall[at(x, y - 1)] && !wall[at(x, y + 1)] && wall[at(x - 1, y)] && wall[at(x + 1, y)];
    if (horizontal || vertical) {
      wall[at(x, y)] = 0;
      opened += 1;
    }
  }

  const start = { x: 1, y: 1 };
  const dist = distances(wall, width, height, start);

  // The gate stands on the room farthest from where the firefly wakes.
  let gate = start;
  let best = -1;
  for (let cy = 0; cy < spec.rows; cy += 1) {
    for (let cx = 0; cx < spec.cols; cx += 1) {
      const x = cx * 2 + 1;
      const y = cy * 2 + 1;
      if (dist[at(x, y)] > best) {
        best = dist[at(x, y)];
        gate = { x, y };
      }
    }
  }

  // Shards sit on far rooms, spread apart so collecting them tours the
  // whole maze instead of one corner of it.
  const rooms = [];
  for (let cy = 0; cy < spec.rows; cy += 1) {
    for (let cx = 0; cx < spec.cols; cx += 1) {
      const x = cx * 2 + 1;
      const y = cy * 2 + 1;
      rooms.push({ x, y, d: dist[at(x, y)] });
    }
  }
  rooms.sort((a, b) => b.d - a.d);
  const shards = [];
  for (const room of rooms) {
    if (shards.length >= 3) break;
    if (room.x === start.x && room.y === start.y) continue;
    if (room.x === gate.x && room.y === gate.y) continue;
    const tooClose = shards.some((s) => Math.abs(s.x - room.x) + Math.abs(s.y - room.y) < 7);
    if (tooClose) continue;
    shards.push({ x: room.x, y: room.y, taken: false });
  }
  // Tiny mazes might not fit the spread rule; top up from the far list.
  for (const room of rooms) {
    if (shards.length >= 3) break;
    if (shards.some((s) => s.x === room.x && s.y === room.y)) continue;
    if ((room.x === start.x && room.y === start.y) || (room.x === gate.x && room.y === gate.y)) continue;
    shards.push({ x: room.x, y: room.y, taken: false });
  }

  return { spec, width, height, wall, start, gate, shards, par: best };
}

export function distances(wall, width, height, from) {
  const dist = new Int32Array(width * height).fill(-1);
  const queue = [from];
  dist[from.y * width + from.x] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const d = dist[cur.y * width + cur.x];
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (wall[ny * width + nx]) continue;
      if (dist[ny * width + nx] !== -1) continue;
      dist[ny * width + nx] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest open route between two tiles, as the list of tiles to step
// onto (the starting tile itself is left out). Empty when unreachable.
export function routeTo(maze, from, to) {
  const { wall, width, height } = maze;
  if (wall[to.y * width + to.x]) return [];
  const prev = new Int32Array(width * height).fill(-2);
  const queue = [from];
  prev[from.y * width + from.x] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (wall[ny * width + nx]) continue;
      if (prev[ny * width + nx] !== -2) continue;
      prev[ny * width + nx] = cur.y * width + cur.x;
      queue.push({ x: nx, y: ny });
    }
  }
  if (prev[to.y * width + to.x] === -2) return [];
  const path = [];
  let cursor = to.y * width + to.x;
  while (cursor !== -1 && cursor !== from.y * width + from.x) {
    path.push({ x: cursor % width, y: Math.floor(cursor / width) });
    cursor = prev[cursor];
  }
  path.reverse();
  return path;
}
