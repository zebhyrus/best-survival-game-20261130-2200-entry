// The castaway: movement, gathering, eating, fighting back and staying
// alive. Hunger drains always, faster while running and in the rain;
// health falls when hunger is empty or a wolf lands a bite, and comes back
// slowly while the belly is full.

import { isWalkable, nearestResource, terrainAt, WATER, POND } from './world.js';
import { addItem, countOf, eatFood, hasItem } from './items.js';
import { nearestWolf } from './wolves.js';

const WALK_SPEED = 150;
const RUN_SPEED = 232;
const GATHER_TIME = 0.9;
const GATHER_TIME_AXE = 0.45;
const REACH = 82;

/** Fresh player state at the island spawn point. */
export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    faceX: 0,
    faceY: 1,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    maxHunger: 100,
    moving: false,
    running: false,
    gather: null,
    attackCd: 0,
    hurtFlash: 0,
    walkPhase: 0,
    stepCd: 0,
  };
}

/** Push a circle out of water and walls; returns the corrected position. */
function collide(G, x, y, radius) {
  // Water and ponds block: test the four points around the circle.
  for (const [ox, oy] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
    const code = terrainAt(G.world, x + ox, y + oy);
    if (code === WATER || code === POND) return null;
  }
  // Walls block: push out of their circles.
  for (const wall of G.world.walls) {
    const dx = x - wall.x;
    const dy = y - wall.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const min = radius + 26;
    if (d < min && d > 0.01) {
      const push = min - d;
      x += (dx / d) * push;
      y += (dy / d) * push;
    }
  }
  return { x, y };
}

/** A lit campfire within range of the player, for cooking and refuelling. */
export function nearestFire(G, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const fire of G.world.fires) {
    if (!fire.lit) continue;
    const dx = fire.x - G.player.x;
    const dy = fire.y - G.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = fire;
    }
  }
  return best;
}

/** One frame of the castaway. G carries world, input, inventory and audio. */
export function updatePlayer(G, dt) {
  const p = G.player;
  const input = G.input;

  // --- movement: WASD or arrows, smooth acceleration, Shift to run ---
  let mx = 0;
  let my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
  const len = Math.sqrt(mx * mx + my * my);
  if (len > 0) {
    mx /= len;
    my /= len;
  }
  p.running = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
  const speed = p.running ? RUN_SPEED : WALK_SPEED;
  const accel = 1400;
  p.vx += (mx * speed - p.vx) * Math.min(1, (accel / speed) * dt);
  p.vy += (my * speed - p.vy) * Math.min(1, (accel / speed) * dt);
  p.moving = Math.abs(p.vx) + Math.abs(p.vy) > 12;
  if (p.moving) {
    p.faceX = p.vx / Math.max(1, Math.hypot(p.vx, p.vy));
    p.faceY = p.vy / Math.max(1, Math.hypot(p.vx, p.vy));
    p.walkPhase += dt * (p.running ? 13 : 9);
  }

  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;
  const movedX = collide(G, nx, p.y, 14);
  if (movedX) p.x = movedX.x;
  else p.vx = 0;
  const movedY = collide(G, p.x, ny, 14);
  if (movedY) p.y = movedY.y;
  else p.vy = 0;
  if (!isWalkable(G.world, p.x, p.y)) {
    // Safety net: never end a frame standing in water.
    p.x -= p.vx * dt;
    p.y -= p.vy * dt;
    p.vx = 0;
    p.vy = 0;
  }

  // --- hunger and health ---
  const drain = (p.running ? 0.85 : 0.34) + (G.rain.active ? 0.12 : 0);
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - 2.2 * dt);
  } else if (p.hunger > 70 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + 1.1 * dt);
  }
  if (p.attackCd > 0) p.attackCd -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt * 2.2;

  // --- eating: Q takes the best food in the bag ---
  if (input.pressed.has('KeyQ')) {
    const fed = eatFood(G.inv);
    if (fed > 0) {
      p.hunger = Math.min(p.maxHunger, p.hunger + fed);
      G.audio.eat();
      addFloat(G, p.x, p.y - 30, `+${fed} hunger`, '#ffb347');
    }
  }

  // --- gathering and fighting: hold the mouse on a resource, click a wolf ---
  const mouse = input.mouse;
  const wx = G.camera.x + mouse.x / G.camera.zoom;
  const wy = G.camera.y + mouse.y / G.camera.zoom;
  const hasAxe = hasItem(G.inv, 'axe');
  const gatherTime = hasAxe ? GATHER_TIME_AXE : GATHER_TIME;

  const target = nearestResource(G.world, p.x, p.y, REACH);
  if (mouse.down && target) {
    if (!p.gather || p.gather.res !== target) {
      p.gather = { res: target, progress: 0 };
    }
    p.gather.progress += dt / gatherTime;
    if (p.gather.progress >= 1) {
      p.gather.progress = 0;
      hitResource(G, target, hasAxe);
    }
  } else {
    p.gather = null;
  }

  if (mouse.clicked) {
    const wolf = nearestWolf(G, p.x, p.y, 78);
    if (wolf && !target) {
      strikeWolf(G, wolf, hasAxe);
    }
  }
}

/** One gather hit: yield, sound, floating text, and the resource wears out. */
function hitResource(G, res, hasAxe) {
  const p = G.player;
  G.audio.chop();
  let gained = [];
  if (res.kind === 'tree') {
    gained = [['wood', 2]];
    if (Math.random() < 0.5) gained.push(['fiber', 1]);
  } else if (res.kind === 'rock') {
    gained = [['stone', 2]];
  } else {
    gained = [['berry', 2]];
  }
  for (const [id, n] of gained) {
    addItem(G.inv, id, n);
    G.stats.gathered[id] = (G.stats.gathered[id] || 0) + n;
  }
  addFloat(G, res.x, res.y - 26, `+${gained.map(([id, n]) => `${n} ${id}`).join(' +')}`, '#ffe9a8');
  res.hp -= 1;
  if (res.hp <= 0) {
    const i = G.world.resources.indexOf(res);
    if (i >= 0) G.world.resources.splice(i, 1);
    if (res.kind === 'tree') addItem(G.inv, 'wood', 1);
    addFloat(G, res.x, res.y - 44, res.kind === 'tree' ? 'Tree felled' : res.kind === 'rock' ? 'Rock cleared' : 'Bush picked clean', '#cfe8ff');
  }
  p.gather = null;
}

/** A click on a nearby wolf: damage, knockback and a yelp. */
function strikeWolf(G, wolf, hasAxe) {
  const p = G.player;
  if (p.attackCd > 0) return;
  p.attackCd = 0.45;
  const dmg = hasAxe ? 12 : 6;
  wolf.hp -= dmg;
  wolf.hitFlash = 0.25;
  const dx = wolf.x - p.x;
  const dy = wolf.y - p.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  wolf.x += (dx / d) * 26;
  wolf.y += (dy / d) * 26;
  wolf.stagger = 0.35;
  G.audio.chop();
  addFloat(G, wolf.x, wolf.y - 26, `-${dmg}`, '#ff8a7a');
  if (wolf.hp <= 0) {
    const i = G.wolves.indexOf(wolf);
    if (i >= 0) G.wolves.splice(i, 1);
    addItem(G.inv, 'fiber', 2);
    G.stats.wolvesSlain += 1;
    G.audio.wolfDie();
    addFloat(G, wolf.x, wolf.y - 40, 'Wolf driven off! +2 fiber', '#ffe9a8');
  }
}

/** Floating pickup text, drawn by the HUD. */
export function addFloat(G, x, y, text, color) {
  G.floats.push({ x, y, text, color, life: 1.4 });
  if (G.floats.length > 24) G.floats.shift();
}
