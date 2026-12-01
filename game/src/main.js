// Ember Isle: a castaway survival game on a procedural island. Gather by
// day, keep the fire burning, and do not let the wolves find you in the dark.
// The loop owns the clock; each module owns one job (see the files in src/).

import { createWorld, addCampfire, addWall, isWalkable } from './world.js';
import { DAY_LENGTH_SECONDS, isNight, clockLabel } from './daynight.js';
import { createInput, endFrame } from './input.js';
import { createAudio } from './audio.js';
import { createInventory, addItem, removeItem, RECIPES, craft, canCraft, hasItem } from './items.js';
import { createPlayer, updatePlayer, nearestFire, addFloat } from './player.js';
import { updateWolves, spawnWolf, spawnWolfAtEdge } from './wolves.js';
import { drawHUD, inventorySlotAt, craftPanelLayout } from './hud.js';
import { drawWorld } from './render.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const FIRE_FUEL_SECONDS = 150;
const FEED_FIRE_WOOD_SECONDS = 40;

/** Scene presets for screenshots, from the page's query string. */
function readParams() {
  const q = new URLSearchParams(window.location.search);
  return {
    seed: Number(q.get('seed') || 7),
    shot: q.get('shot') || null,
    time: q.get('t') === null ? null : Number(q.get('t')),
    rain: q.get('rain') === '1',
    zoom: q.get('zoom') === null ? null : Number(q.get('zoom')),
  };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = readParams();

const G = {
  seed: params.seed,
  time: 0.08,
  day: 1,
  elapsed: 0,
  night: false,
  world: createWorld(params.seed),
  player: null,
  wolves: [],
  inv: createInventory(),
  camera: { x: 0, y: 0, zoom: 1 },
  input: createInput(canvas),
  audio: createAudio(),
  floats: [],
  rain: { active: false, until: 0, nextIn: 45 + Math.random() * 45 },
  stats: { gathered: {}, wolvesSlain: 0 },
  craftOpen: false,
  banner: null,
  spawnTimer: 4,
  nearestFire: false,
  nearFireLow: false,
  shot: params.shot,
};
G.player = createPlayer(G.world.spawn);
G.audio.unlock();

window.addEventListener('pointerdown', () => G.audio.unlock(), { once: true });
window.addEventListener('keydown', () => G.audio.unlock(), { once: true });

/** Give the player starting stock for a staged scene. */
function stock(stockList) {
  for (const [id, n] of stockList) addItem(G.inv, id, n);
}

/** Put a wolf at a fixed offset from the player, for a staged scene. */
function stageWolf(dx, dy) {
  const x = G.player.x + dx;
  const y = G.player.y + dy;
  placeWolfNear(x, y);
}

/** Put a wolf at (x, y), nudging to the nearest walkable ground if needed. */
function placeWolfNear(x, y) {
  for (let r = 0; r <= 160; r += 40) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const px = x + Math.cos(ang) * r;
      const py = y + Math.sin(ang) * r;
      if (px > 60 && py > 60 && px < G.world.cols * 48 - 60 && py < G.world.rows * 48 - 60 && isWalkable(G.world, px, py)) {
        spawnWolf(G, px, py);
        return;
      }
    }
  }
  spawnWolfAtEdge(G);
}

/**
 * Arrange a scene for a screenshot: the time of day, what the bag holds,
 * where the fire burns and where the wolves stand. The game underneath is
 * the same game the player plays.
 */
function applyShot(shot) {
  if (shot === 'cover') {
    // Midday, the castaway by a lit campfire, a full bag, a wolf far off.
    G.time = 0.32;
    stock([['wood', 12], ['stone', 8], ['fiber', 4], ['berry', 6], ['torch', 1], ['axe', 1]]);
    addCampfire(G.world, G.player.x + 90, G.player.y + 40);
    stageWolf(430, -260);
  } else if (shot === 'night') {
    // Deep night: firelight, torch in hand, three wolves at the light's edge.
    G.time = 0.82;
    stock([['wood', 10], ['stone', 6], ['fiber', 4], ['berry', 8], ['cooked', 2], ['torch', 1], ['axe', 1]]);
    const fire = addCampfire(G.world, G.player.x + 70, G.player.y + 30);
    for (const [dx, dy] of [[240, -90], [-230, 120], [90, 250]]) {
      placeWolfNear(fire.x + dx, fire.y + dy);
    }
  } else if (shot === 'craft') {
    // Late morning, the crafting menu open over a well-stocked bag.
    G.time = 0.35;
    G.craftOpen = true;
    stock([['wood', 14], ['stone', 10], ['fiber', 6], ['berry', 8], ['torch', 1], ['axe', 1]]);
    addCampfire(G.world, G.player.x + 110, G.player.y + 60);
  } else if (shot === 'sunset') {
    // Sunset in the rain, pulled back for a wide view of the island.
    G.time = 0.52;
    G.rain.active = true;
    G.rain.until = 1e9;
    G.camera.zoom = 0.72;
    stock([['wood', 8], ['stone', 5], ['fiber', 3], ['berry', 5], ['torch', 1]]);
    addCampfire(G.world, G.player.x + 200, G.player.y - 110);
    stageWolf(-320, 180);
  }
}

if (params.time !== null) G.time = params.time;
if (params.rain) {
  G.rain.active = true;
  G.rain.until = 1e9;
}
if (params.zoom !== null) G.camera.zoom = params.zoom;
if (params.shot) applyShot(params.shot);
// Start already in the staged time of day, so a night scene does not flash
// the nightfall banner on its first frame; real transitions still banner.
G.night = isNight(G.time);

/** Centre the camera on the player, clamped to the island. */
function followCamera() {
  const zoom = G.camera.zoom;
  const worldW = G.world.cols * G.world.tile;
  const worldH = G.world.rows * G.world.tile;
  const viewW = VIEW_W / zoom;
  const viewH = VIEW_H / zoom;
  G.camera.x = Math.max(0, Math.min(worldW - viewW, G.player.x - viewW / 2));
  G.camera.y = Math.max(0, Math.min(worldH - viewH, G.player.y - viewH / 2));
  if (worldW < viewW) G.camera.x = (worldW - viewW) / 2;
  if (worldH < viewH) G.camera.y = (worldH - viewH) / 2;
}

/** Clicks on the HUD: crafting rows first, then food in the inventory. */
function handleUiClick() {
  const m = G.input.mouse;
  if (!m.clicked) return false;
  if (G.craftOpen) {
    const panel = craftPanelLayout(G);
    for (const row of panel.rows) {
      if (m.x >= row.x && m.x <= row.x + row.w && m.y >= row.y && m.y <= row.y + row.h) {
        const recipe = row.recipe;
        if (canCraft(G.inv, recipe, G.nearestFire)) {
          const made = craft(G.inv, recipe, G.nearestFire);
          G.audio.craft();
          if (made === 'campfire') {
            const fx = G.player.x + G.player.faceX * 56;
            const fy = G.player.y + G.player.faceY * 56;
            addCampfire(G.world, fx, fy);
            G.audio.ignite();
            addFloat(G, fx, fy - 30, 'Campfire lit', '#ffe9a8');
          } else if (made === 'wall') {
            const wx = G.player.x + G.player.faceX * 52;
            const wy = G.player.y + G.player.faceY * 52;
            const angle = Math.atan2(G.player.faceY, G.player.faceX) + Math.PI / 2;
            addWall(G.world, wx, wy, angle);
            addFloat(G, wx, wy - 30, 'Wall raised', '#ffe9a8');
          } else if (made) {
            addFloat(G, G.player.x, G.player.y - 34, `Crafted ${made}`, '#ffe9a8');
          }
        } else {
          addFloat(G, G.player.x, G.player.y - 34, 'Cannot craft that yet', '#ff9a8a');
        }
        m.clicked = false;
        return true;
      }
    }
  }
  const slot = inventorySlotAt(m.x, m.y);
  if (slot >= 0) {
    const item = G.inv.slots[slot];
    if (item && (item.id === 'berry' || item.id === 'cooked')) {
      removeItem(G.inv, item.id, 1);
      const fed = item.id === 'cooked' ? 45 : 15;
      G.player.hunger = Math.min(G.player.maxHunger, G.player.hunger + fed);
      G.audio.eat();
      addFloat(G, G.player.x, G.player.y - 30, `+${fed} hunger`, '#ffb347');
    }
    m.clicked = false;
    return true;
  }
  return false;
}

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.elapsed += dt;

  // --- the clock: a full day every five minutes ---
  G.time += dt / DAY_LENGTH_SECONDS;
  if (G.time >= 1) {
    G.time -= 1;
    G.day += 1;
    G.banner = { text: `Day ${G.day}`, until: G.elapsed + 2.5 };
  }
  const wasNight = G.night;
  G.night = isNight(G.time);
  if (G.night && !wasNight) {
    G.banner = { text: `Night ${G.day} — the wolves are out`, until: G.elapsed + 3 };
    G.audio.growl();
  }

  // --- rain: an occasional shower that hurries hunger along ---
  if (!G.rain.active && G.elapsed > G.rain.nextIn) {
    G.rain.active = true;
    G.rain.until = G.elapsed + 18 + Math.random() * 10;
    G.audio.setRain(true);
  } else if (G.rain.active && G.elapsed > G.rain.until) {
    G.rain.active = false;
    G.rain.nextIn = G.elapsed + 50 + Math.random() * 60;
    G.audio.setRain(false);
  }

  // --- fire state: fuel burns down, F feeds it with wood ---
  const fire = nearestFire(G, 200);
  G.nearestFire = fire !== null;
  G.nearFireLow = false;
  for (const f of G.world.fires) {
    if (!f.lit) continue;
    f.fuel -= dt;
    if (f.fuel <= 0) {
      f.lit = false;
      addFloat(G, f.x, f.y - 30, 'The fire has gone out', '#ff9a8a');
    } else if (fire === f && f.fuel < 45) {
      G.nearFireLow = true;
    }
  }
  if (G.input.pressed.has('KeyF') && fire && fire.fuel < FIRE_FUEL_SECONDS) {
    if (removeItem(G.inv, 'wood', 1)) {
      fire.fuel = Math.min(FIRE_FUEL_SECONDS, fire.fuel + FEED_FIRE_WOOD_SECONDS);
      G.audio.ignite();
      addFloat(G, fire.x, fire.y - 30, '+40s of fire', '#ffe9a8');
    }
  }

  // --- menus ---
  if (G.input.pressed.has('KeyC')) G.craftOpen = !G.craftOpen;
  if (G.input.pressed.has('Escape')) G.craftOpen = false;
  if (G.input.pressed.has('KeyM')) G.audio.muted = !G.audio.muted;

  // --- the world, then the HUD ---
  handleUiClick();
  updatePlayer(G, dt);
  updateWolves(G, dt);
  for (const f of G.floats) {
    f.life -= dt;
    f.y -= 18 * dt;
  }
  G.floats = G.floats.filter((f) => f.life > 0);
  followCamera();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawWorld(ctx, G);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawHUD(ctx, G);

  endFrame(G.input);
  requestAnimationFrame(frame);
}

// A handle for automated checks: state, clock and inventory in one place.
window.__ember = { G, version: '1.0.0' };

requestAnimationFrame(frame);
