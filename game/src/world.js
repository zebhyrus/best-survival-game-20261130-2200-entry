// The island: seeded procedural terrain, the things to gather, campfires
// and walls the player builds. Nothing here draws anything; render.js does.

/** Terrain codes. */
export const WATER = 0;
export const SAND = 1;
export const GRASS = 2;
export const FOREST = 3;
export const ROCKGROUND = 4;
export const POND = 5;

/** Size of one terrain tile in world pixels. */
export const TILE = 48;
/** Island width and height in tiles. */
export const COLS = 72;
export const ROWS = 72;

/** Deterministic random stream from a seed (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Small value-noise field: a grid of random values, bilinearly smoothed. */
function makeNoise(rng, cells) {
  const grid = [];
  for (let y = 0; y <= cells; y++) {
    grid.push([]);
    for (let x = 0; x <= cells; x++) grid[y].push(rng());
  }
  const fade = (v) => v * v * (3 - 2 * v);
  return function noise(x, y) {
    const gx = Math.max(0, Math.min(cells - 0.001, x));
    const gy = Math.max(0, Math.min(cells - 0.001, y));
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = fade(gx - x0);
    const fy = fade(gy - y0);
    const a = grid[y0][x0];
    const b = grid[y0][x0 + 1];
    const c = grid[y0 + 1][x0];
    const d = grid[y0 + 1][x0 + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/**
 * Build the island for a seed: terrain grid, gatherable resources, a few
 * decorative bits and an empty list of player-built structures.
 */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const noiseA = makeNoise(rng, 14);
  const noiseB = makeNoise(rng, 22);
  const terrain = new Uint8Array(COLS * ROWS);
  const cx = COLS / 2;
  const cy = ROWS / 2;

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const dx = (x - cx) / (COLS / 2);
      const dy = (y - cy) / (ROWS / 2);
      const d = Math.sqrt(dx * dx + dy * dy);
      const falloff = Math.max(0, 1 - Math.pow(d, 1.6));
      const n = noiseA(x * 0.16, y * 0.16) * 0.6 + noiseB(x * 0.3 + 7, y * 0.3 + 3) * 0.4;
      const e = falloff * 0.75 + n * 0.45 - 0.12;
      let code;
      if (e < 0.3) code = WATER;
      else if (e < 0.38) code = SAND;
      else if (e > 0.82) code = ROCKGROUND;
      else if (noiseB(x * 0.2 + 31, y * 0.2 + 17) > 0.58) code = FOREST;
      else code = GRASS;
      terrain[y * COLS + x] = code;
    }
  }

  // A few ponds: small water blobs inside the grass.
  for (let p = 0; p < 3; p++) {
    const px = 14 + Math.floor(rng() * (COLS - 28));
    const py = 14 + Math.floor(rng() * (ROWS - 28));
    const r = 3 + Math.floor(rng() * 3);
    for (let y = py - r; y <= py + r; y++) {
      for (let x = px - r; x <= px + r; x++) {
        if (x < 1 || y < 1 || x >= COLS - 1 || y >= ROWS - 1) continue;
        const d = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
        if (d <= r && terrain[y * COLS + x] !== WATER) terrain[y * COLS + x] = POND;
      }
    }
  }

  const world = {
    seed,
    cols: COLS,
    rows: ROWS,
    tile: TILE,
    terrain,
    resources: [],
    decor: [],
    fires: [],
    walls: [],
    spawn: { x: (COLS / 2) * TILE, y: (ROWS / 2) * TILE },
  };

  const tileCenter = (tx, ty) => ({
    x: tx * TILE + TILE / 2 + (rng() - 0.5) * 22,
    y: ty * TILE + TILE / 2 + (rng() - 0.5) * 22,
  });

  // Scatter resources: trees in the forest, rocks on stony ground, berry
  // bushes on the grass. Rejection sampling, capped so gen always ends.
  const wanted = { tree: 110, rock: 55, bush: 45 };
  const placed = { tree: 0, rock: 0, bush: 0 };
  for (let tries = 0; tries < 6000 && (placed.tree < wanted.tree || placed.rock < wanted.rock || placed.bush < wanted.bush); tries++) {
    const tx = 2 + Math.floor(rng() * (COLS - 4));
    const ty = 2 + Math.floor(rng() * (ROWS - 4));
    const code = terrain[ty * COLS + tx];
    let kind = null;
    if (code === FOREST && placed.tree < wanted.tree && rng() < 0.55) kind = 'tree';
    else if (code === ROCKGROUND && placed.rock < wanted.rock && rng() < 0.6) kind = 'rock';
    else if (code === GRASS && placed.bush < wanted.bush && rng() < 0.16) kind = 'bush';
    if (!kind) continue;
    const at = tileCenter(tx, ty);
    const hp = kind === 'tree' ? 3 : kind === 'rock' ? 4 : 2;
    world.resources.push({ kind, x: at.x, y: at.y, hp, maxHp: hp, sway: rng() * Math.PI * 2 });
    placed[kind]++;
  }

  // Decorative pebbles, flowers, shells and grass tufts.
  const decorKinds = ['pebble', 'flower', 'shell', 'tuft'];
  for (let i = 0; i < 170; i++) {
    const tx = 1 + Math.floor(rng() * (COLS - 2));
    const ty = 1 + Math.floor(rng() * (ROWS - 2));
    const code = terrain[ty * COLS + tx];
    if (code !== GRASS && code !== SAND && code !== FOREST) continue;
    const at = tileCenter(tx, ty);
    world.decor.push({ kind: decorKinds[Math.floor(rng() * decorKinds.length)], x: at.x, y: at.y, s: 0.7 + rng() * 0.6 });
  }

  // Spawn on a grass tile near the island centre.
  outer: for (let r = 0; r < 20; r++) {
    for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++) {
      for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++) {
        if (x < 1 || y < 1 || x >= COLS - 1 || y >= ROWS - 1) continue;
        if (terrain[y * COLS + x] === GRASS) {
          world.spawn = { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
          break outer;
        }
      }
    }
  }
  return world;
}

/** Terrain code at world pixel coordinates (WATER outside the island). */
export function terrainAt(world, px, py) {
  const tx = Math.floor(px / world.tile);
  const ty = Math.floor(py / world.tile);
  if (tx < 0 || ty < 0 || tx >= world.cols || ty >= world.rows) return WATER;
  return world.terrain[ty * world.cols + tx];
}

/** True when a creature can stand at world pixel coordinates. */
export function isWalkable(world, px, py) {
  const code = terrainAt(world, px, py);
  return code !== WATER && code !== POND;
}

/** Closest living resource within maxDist pixels, or null. */
export function nearestResource(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const res of world.resources) {
    if (res.hp <= 0) continue;
    const dx = res.x - x;
    const dy = res.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = res;
    }
  }
  return best;
}

/** Light a campfire: light, warmth and a circle wolves will not enter. */
export function addCampfire(world, x, y) {
  const fire = { x, y, fuel: 150, lit: true };
  world.fires.push(fire);
  return fire;
}

/** Raise a wooden wall segment that blocks wolves. */
export function addWall(world, x, y, angle) {
  const wall = { x, y, angle, hp: 40, maxHp: 40 };
  world.walls.push(wall);
  return wall;
}
