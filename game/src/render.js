// Rendering: the island, its creatures and its light. Everything is drawn
// from code on one canvas: terrain tiles, procedural trees and rocks, the
// castaway, the wolves, campfire glow, and the night itself as a darkness
// layer with holes cut where the light is.

import { WATER, SAND, GRASS, FOREST, ROCKGROUND, POND, TILE } from './world.js';
import { darknessLevel, ambientTint, isNight } from './daynight.js';

const W = 1280;
const H = 720;

// Reused offscreen layer for the night darkness, so we never allocate per frame.
let lightLayer = null;
let lightCtx = null;

function tileShade(tx, ty, base) {
  const h = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
  const v = (h % 100) / 100;
  return base.map((c) => Math.max(0, Math.min(255, Math.round(c + (v - 0.5) * 14))));
}

function rgb(c) {
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const TERRAIN_COLORS = {
  [SAND]: [232, 210, 154],
  [GRASS]: [93, 155, 74],
  [FOREST]: [63, 122, 55],
  [ROCKGROUND]: [141, 141, 148],
  [POND]: [63, 143, 158],
};

/** Draw the whole world in world space, then light, weather and sky. */
export function drawWorld(ctx, G) {
  const cam = G.camera;
  const zoom = cam.zoom;
  ctx.save();
  ctx.setTransform(zoom, 0, 0, zoom, -cam.x * zoom, -cam.y * zoom);

  const world = G.world;
  const worldW = world.cols * world.tile;
  const worldH = world.rows * world.tile;
  const x0 = Math.max(0, Math.floor(cam.x / world.tile) - 1);
  const x1 = Math.min(world.cols - 1, Math.ceil((cam.x + W / zoom) / world.tile) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / world.tile) - 1);
  const y1 = Math.min(world.rows - 1, Math.ceil((cam.y + H / zoom) / world.tile) + 1);

  // --- sea: the whole visible area, with slow travelling wave lines ---
  const seaGrad = ctx.createLinearGradient(cam.x, cam.y, cam.x, cam.y + H / zoom);
  seaGrad.addColorStop(0, '#2f8f8a');
  seaGrad.addColorStop(1, '#1f6f74');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(cam.x - 4, cam.y - 4, W / zoom + 8, H / zoom + 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const wy = cam.y + ((i * 173 + G.elapsed * 22) % (H / zoom + 120)) - 60;
    const wx = cam.x + ((i * 311) % (W / zoom + 200)) - 100;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 40, wy - 8, wx + 84, wy);
    ctx.stroke();
  }

  // --- terrain tiles ---
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const code = world.terrain[ty * world.cols + tx];
      if (code === WATER) continue;
      const px = tx * world.tile;
      const py = ty * world.tile;
      ctx.fillStyle = rgb(tileShade(tx, ty, TERRAIN_COLORS[code]));
      ctx.fillRect(px, py, world.tile, world.tile);
      if (code === POND) {
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(px + 24, py + 24, 12, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // --- decorative bits ---
  for (const d of world.decor) {
    if (d.x < cam.x - 40 || d.x > cam.x + W / zoom + 40 || d.y < cam.y - 40 || d.y > cam.y + H / zoom + 40) continue;
    const s = d.s;
    if (d.kind === 'pebble') {
      ctx.fillStyle = '#b9b9bd';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 3 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = '#e8e36a';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d6455a';
      ctx.beginPath();
      ctx.arc(d.x + 5 * s, d.y + 2, 2.4 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'shell') {
      ctx.fillStyle = '#f2e6d0';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 4 * s, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#4d8a3e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x - 4 * s, d.y + 3 * s);
      ctx.lineTo(d.x - 5 * s, d.y - 5 * s);
      ctx.moveTo(d.x, d.y + 3 * s);
      ctx.lineTo(d.x, d.y - 6 * s);
      ctx.moveTo(d.x + 4 * s, d.y + 3 * s);
      ctx.lineTo(d.x + 5 * s, d.y - 5 * s);
      ctx.stroke();
    }
  }

  // --- gatherable resources ---
  for (const res of world.resources) {
    if (res.x < cam.x - 80 || res.x > cam.x + W / zoom + 80 || res.y < cam.y - 80 || res.y > cam.y + H / zoom + 80) continue;
    if (res.kind === 'tree') drawTree(ctx, res, G.elapsed);
    else if (res.kind === 'rock') drawRock(ctx, res);
    else drawBush(ctx, res);
    if (res.hp < res.maxHp) {
      const w = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(res.x - w / 2, res.y - 46, w, 5);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(res.x - w / 2, res.y - 46, w * (res.hp / res.maxHp), 5);
    }
  }

  // --- walls ---
  for (const wall of world.walls) {
    ctx.save();
    ctx.translate(wall.x, wall.y);
    ctx.rotate(wall.angle);
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-26, -8, 52, 16);
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-26, -8, 52, 5);
    ctx.strokeStyle = '#5e3a17';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -8, 52, 16);
    ctx.beginPath();
    ctx.moveTo(-9, -8);
    ctx.lineTo(-9, 8);
    ctx.moveTo(9, -8);
    ctx.lineTo(9, 8);
    ctx.stroke();
    if (wall.hp < wall.maxHp) {
      ctx.strokeStyle = 'rgba(30,16,6,0.8)';
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(-10, 2);
      ctx.lineTo(-16, 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- campfires, with glow and flame ---
  for (const fire of world.fires) {
    drawFire(ctx, fire, G.elapsed);
  }

  // --- wolves, then the player on top ---
  for (const wolf of G.wolves) drawWolf(ctx, wolf, G);
  drawPlayer(ctx, G);

  ctx.restore();

  // --- warm sky wash at sunset and dawn ---
  const tint = ambientTint(G.time);
  if (tint) {
    ctx.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},${tint.alpha})`;
    ctx.fillRect(0, 0, W, H);
  }

  // --- night: a dark layer with light holes cut out ---
  const dark = darknessLevel(G.time);
  if (dark > 0.01) {
    if (!lightLayer) {
      lightLayer = document.createElement('canvas');
      lightLayer.width = W;
      lightLayer.height = H;
      lightCtx = lightLayer.getContext('2d');
    }
    lightCtx.setTransform(1, 0, 0, 1, 0, 0);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, W, H);
    lightCtx.fillStyle = `rgba(3, 7, 24, ${dark})`;
    lightCtx.fillRect(0, 0, W, H);
    lightCtx.globalCompositeOperation = 'destination-out';
    const hole = (sx, sy, r) => {
      const g = lightCtx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, r, 0, Math.PI * 2);
      lightCtx.fill();
    };
    const px = (G.player.x - cam.x) * zoom;
    const py = (G.player.y - cam.y) * zoom;
    const hasTorch = G.inv.slots.some((s) => s && s.id === 'torch');
    hole(px, py, hasTorch ? 200 : 105);
    for (const fire of world.fires) {
      if (!fire.lit) continue;
      hole((fire.x - cam.x) * zoom, (fire.y - cam.y) * zoom, 290);
    }
    ctx.drawImage(lightLayer, 0, 0);
    // Warm glow pools around the fires, over the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of world.fires) {
      if (!fire.lit) continue;
      const fx = (fire.x - cam.x) * zoom;
      const fy = (fire.y - cam.y) * zoom;
      const flicker = 0.1 + 0.03 * Math.sin(G.elapsed * 11 + fire.x);
      const g = ctx.createRadialGradient(fx, fy, 8, fx, fy, 200);
      g.addColorStop(0, `rgba(255, 170, 60, ${flicker + 0.1})`);
      g.addColorStop(1, 'rgba(255, 120, 30, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, 200, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- rain streaks ---
  if (G.rain.active) {
    ctx.save();
    ctx.strokeStyle = 'rgba(188, 216, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = (i * 137 + 40) % (W + 60) - 30;
      const ry = (i * 211 + G.elapsed * 780) % (H + 40) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 22);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawTree(ctx, res, elapsed) {
  const sway = Math.sin(elapsed * 0.9 + res.sway) * 3;
  ctx.fillStyle = '#5e3a17';
  ctx.fillRect(res.x - 4, res.y - 6, 8, 22);
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath();
  ctx.arc(res.x + sway, res.y - 26, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f8a37';
  ctx.beginPath();
  ctx.arc(res.x - 10 + sway, res.y - 14, 14, 0, Math.PI * 2);
  ctx.arc(res.x + 11 + sway, res.y - 16, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#57a047';
  ctx.beginPath();
  ctx.arc(res.x + sway - 4, res.y - 32, 9, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, res) {
  ctx.fillStyle = '#7d838c';
  ctx.beginPath();
  ctx.moveTo(res.x - 18, res.y + 8);
  ctx.lineTo(res.x - 12, res.y - 14);
  ctx.lineTo(res.x + 6, res.y - 18);
  ctx.lineTo(res.x + 19, res.y - 2);
  ctx.lineTo(res.x + 14, res.y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9adb4';
  ctx.beginPath();
  ctx.moveTo(res.x - 10, res.y - 12);
  ctx.lineTo(res.x + 4, res.y - 16);
  ctx.lineTo(res.x + 10, res.y - 6);
  ctx.lineTo(res.x - 4, res.y - 4);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, res) {
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath();
  ctx.arc(res.x - 9, res.y - 4, 11, 0, Math.PI * 2);
  ctx.arc(res.x + 9, res.y - 3, 11, 0, Math.PI * 2);
  ctx.arc(res.x, res.y - 12, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d6455a';
  for (const [ox, oy] of [[-8, -8], [4, -14], [10, -4], [-2, -2]]) {
    ctx.beginPath();
    ctx.arc(res.x + ox, res.y + oy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFire(ctx, fire, elapsed) {
  if (!fire.lit) {
    // Burnt-out ring: grey stones, no flame.
    ctx.fillStyle = '#6b6b70';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 16, fire.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  const flick = Math.sin(elapsed * 11 + fire.x * 0.13) * 0.5 + Math.sin(elapsed * 23 + fire.y * 0.07) * 0.5;
  ctx.fillStyle = '#6b6b70';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(fire.x + Math.cos(a) * 17, fire.y + Math.sin(a) * 13, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5e3a17';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(fire.x - 11, fire.y + 6);
  ctx.lineTo(fire.x + 11, fire.y - 4);
  ctx.moveTo(fire.x - 11, fire.y - 4);
  ctx.lineTo(fire.x + 11, fire.y + 6);
  ctx.stroke();
  const flame = (scale, color) => {
    const h = 26 * scale + flick * 3 * scale;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(fire.x, fire.y - h);
    ctx.quadraticCurveTo(fire.x + 11 * scale, fire.y - h * 0.4, fire.x + 6 * scale, fire.y + 2);
    ctx.quadraticCurveTo(fire.x, fire.y + 7, fire.x - 6 * scale, fire.y + 2);
    ctx.quadraticCurveTo(fire.x - 11 * scale, fire.y - h * 0.4, fire.x, fire.y - h);
    ctx.fill();
  };
  flame(1, '#e85d1f');
  flame(0.65, '#f5a623');
  flame(0.35, '#ffe9a8');
  // Smoke, rising and fading.
  for (let i = 0; i < 3; i++) {
    const cycle = (elapsed * 0.25 + i / 3) % 1;
    ctx.fillStyle = `rgba(200, 200, 200, ${0.25 * (1 - cycle)})`;
    ctx.beginPath();
    ctx.arc(fire.x + Math.sin(cycle * 9 + i) * 6, fire.y - 30 - cycle * 46, 4 + cycle * 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWolf(ctx, wolf, G) {
  const night = isNight(G.time);
  const bob = Math.sin(wolf.phase) * 2;
  const flash = wolf.hitFlash > 0;
  ctx.save();
  ctx.translate(wolf.x, wolf.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = flash ? '#e8e8e8' : '#7a7f88';
  const darkFur = flash ? '#ffffff' : '#5d6169';
  // Tail and legs.
  ctx.strokeStyle = darkFur;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, -2);
  ctx.quadraticCurveTo(-24, -8, -22, 2);
  ctx.stroke();
  ctx.beginPath();
  for (const lx of [-8, 8]) {
    ctx.moveTo(lx - 3, 6);
    ctx.lineTo(lx - 3 + Math.sin(wolf.phase) * 3, 13);
    ctx.moveTo(lx + 3, 6);
    ctx.lineTo(lx + 3 - Math.sin(wolf.phase) * 3, 13);
  }
  ctx.stroke();
  // Body, head, ears.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = darkFur;
  ctx.beginPath();
  ctx.moveTo(10, -8);
  ctx.lineTo(14, -18);
  ctx.lineTo(18, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(14, -6, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = darkFur;
  ctx.beginPath();
  ctx.moveTo(14, -6);
  ctx.lineTo(24, -3);
  ctx.lineTo(14, 0);
  ctx.closePath();
  ctx.fill();
  // Eyes: red and glowing at night, so the threat reads from far away.
  const eyeGlow = night ? 6 : 2.5;
  ctx.fillStyle = '#ff2e2e';
  ctx.shadowColor = '#ff2e2e';
  ctx.shadowBlur = eyeGlow;
  ctx.beginPath();
  ctx.arc(16, -9, 2.2, 0, Math.PI * 2);
  ctx.arc(20, -8, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Health bar when hurt.
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(-16, -28, 32, 4);
    ctx.fillStyle = '#e5484d';
    ctx.fillRect(-16, -28, 32 * (wolf.hp / wolf.maxHp), 4);
  }
  ctx.restore();
}

function drawPlayer(ctx, G) {
  const p = G.player;
  const hasTorch = G.inv.slots.some((s) => s && s.id === 'torch');
  const hasAxe = G.inv.slots.some((s) => s && s.id === 'axe');
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : 0;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 14 + bob, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  const step = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(-4 + step, 12);
  ctx.moveTo(4, 2);
  ctx.lineTo(4 - step, 12);
  ctx.stroke();
  // Body: a teal shirt.
  ctx.fillStyle = '#2e7f86';
  ctx.beginPath();
  ctx.moveTo(-9, -8);
  ctx.quadraticCurveTo(0, -13, 9, -8);
  ctx.lineTo(10, 6);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();
  // Arm holding a torch or an axe.
  const armX = 10 * Math.sign(p.faceX || 1);
  if (hasTorch) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(armX, -2);
    ctx.lineTo(armX + 6, -12);
    ctx.stroke();
    ctx.fillStyle = '#f5a623';
    ctx.beginPath();
    ctx.arc(armX + 7, -16, 5 + Math.sin(G.elapsed * 12) * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(armX + 7, -16, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (hasAxe) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(armX, -2);
    ctx.lineTo(armX + 8, -14);
    ctx.stroke();
    ctx.fillStyle = '#b9c0c8';
    ctx.fillRect(armX + 4, -18, 10, 6);
  }
  // Head and straw hat.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(0, -16, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9b36c';
  ctx.beginPath();
  ctx.ellipse(0, -20, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c49a4e';
  ctx.beginPath();
  ctx.arc(0, -21, 6, Math.PI, 0);
  ctx.fill();
  // Eyes look where the castaway faces.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(p.faceX * 2 - 2.5, -17 + p.faceY * 1.5, 1.4, 0, Math.PI * 2);
  ctx.arc(p.faceX * 2 + 2.5, -17 + p.faceY * 1.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
