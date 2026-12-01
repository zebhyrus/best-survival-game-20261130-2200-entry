// The HUD: health and hunger, the clock, the eight-slot inventory, the
// crafting panel and every floating word. One art style throughout: rounded
// wooden panels with parchment text, the same as the world it sits over.

import { ITEMS, RECIPES, canCraft, hasItem } from './items.js';
import { clockLabel, skyBody } from './daynight.js';

const W = 1280;
const H = 720;
const SLOT = 54;
const GAP = 6;

/** Inventory bar geometry, shared by drawing and click handling. */
export function inventoryLayout() {
  const total = 8 * SLOT + 7 * GAP;
  return { x: (W - total) / 2, y: H - SLOT - 12, slot: SLOT, gap: GAP };
}

/** Slot index under canvas point (mx, my), or -1. */
export function inventorySlotAt(mx, my) {
  const lay = inventoryLayout();
  if (my < lay.y || my > lay.y + SLOT) return -1;
  const rel = mx - lay.x;
  if (rel < 0) return -1;
  const i = Math.floor(rel / (SLOT + GAP));
  if (i < 0 || i > 7) return -1;
  if (rel - i * (SLOT + GAP) > SLOT) return -1;
  return i;
}

/** Crafting panel geometry: one row per recipe, same for draw and clicks. */
export function craftPanelLayout(G) {
  const rows = [];
  const x = W - 330;
  const y = 92;
  const rowH = 62;
  for (let i = 0; i < RECIPES.length; i++) {
    rows.push({ recipe: RECIPES[i], x, y: y + i * rowH, w: 308, h: rowH - 8 });
  }
  return { x, y, w: 308, rows };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function woodPanel(ctx, x, y, w, h) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(74, 52, 28, 0.92)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#a4713a';
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 233, 196, 0.25)';
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 7);
  ctx.stroke();
  ctx.restore();
}

/** The little picture for one item, drawn from shapes, never an image. */
export function drawItemIcon(ctx, id, x, y, s) {
  const c = s / 2;
  ctx.save();
  ctx.translate(x + c, y + c);
  if (id === 'wood') {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-s * 0.32, -s * 0.1, s * 0.64, s * 0.2);
    ctx.fillStyle = '#5e3a17';
    ctx.fillRect(-s * 0.32, s * 0.06, s * 0.64, s * 0.06);
    ctx.fillStyle = '#c89a5e';
    ctx.beginPath();
    ctx.arc(s * 0.32, 0, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'stone') {
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.18);
    ctx.lineTo(-s * 0.22, -s * 0.22);
    ctx.lineTo(s * 0.12, -s * 0.3);
    ctx.lineTo(s * 0.32, s * 0.05);
    ctx.lineTo(s * 0.18, s * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c9ced4';
    ctx.beginPath();
    ctx.arc(-s * 0.05, -s * 0.08, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'fiber') {
    ctx.strokeStyle = '#7fae4c';
    ctx.lineWidth = s * 0.07;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s * 0.14, s * 0.3);
      ctx.quadraticCurveTo(i * s * 0.2, 0, i * s * 0.1, -s * 0.3);
      ctx.stroke();
    }
  } else if (id === 'berry') {
    ctx.fillStyle = '#d6455a';
    for (const [ox, oy, r] of [[-0.14, 0.08, 0.16], [0.14, 0.1, 0.15], [0, -0.14, 0.16]]) {
      ctx.beginPath();
      ctx.arc(ox * s, oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ff8a9a';
    ctx.beginPath();
    ctx.arc(-s * 0.05, -s * 0.18, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'cooked') {
    ctx.fillStyle = '#b06a28';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.05, s * 0.3, s * 0.2, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8d8b0';
    ctx.lineWidth = s * 0.08;
    ctx.beginPath();
    ctx.moveTo(s * 0.2, s * 0.12);
    ctx.lineTo(s * 0.34, s * 0.3);
    ctx.stroke();
  } else if (id === 'torch') {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-s * 0.05, -s * 0.05, s * 0.1, s * 0.36);
    ctx.fillStyle = '#e8a13a';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.38);
    ctx.quadraticCurveTo(s * 0.16, -s * 0.12, 0, s * 0.02);
    ctx.quadraticCurveTo(-s * 0.16, -s * 0.12, 0, -s * 0.38);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'axe') {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = s * 0.09;
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, s * 0.3);
    ctx.lineTo(s * 0.2, -s * 0.28);
    ctx.stroke();
    ctx.fillStyle = '#b9c0c8';
    ctx.beginPath();
    ctx.moveTo(s * 0.08, -s * 0.34);
    ctx.lineTo(s * 0.36, -s * 0.22);
    ctx.lineTo(s * 0.3, -s * 0.02);
    ctx.lineTo(s * 0.12, -s * 0.12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fill();
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, Math.max(h - 4, (w - 4) * frac), h - 4, (h - 4) / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 3;
  ctx.fillText(label, x + 8, y + h / 2 + 1);
  ctx.restore();
}

/** The current goal line, from what the player has and has not done yet. */
function objectiveLine(G) {
  const hasFire = G.world.fires.some((f) => f.lit);
  if (G.night) return `Night ${G.day} — stay in the firelight. Wolves hunt in the dark.`;
  if (!hasFire) return `Day ${G.day} — gather wood and stone, build a campfire before dark.`;
  if (G.stats.wolvesSlain === 0) return `Day ${G.day} — the fire is lit. Roast berries, raise walls, be ready.`;
  return `Day ${G.day} — you drove off ${G.stats.wolvesSlain} ${G.stats.wolvesSlain === 1 ? 'wolf' : 'wolves'}. Keep the fire burning.`;
}

/** Draw every HUD element. ctx is in screen space (1280x720). */
export function drawHUD(ctx, G) {
  const p = G.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // --- top-left: vitals panel ---
  woodPanel(ctx, 14, 14, 268, 96);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9c4';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER ISLE', 26, 34);
  bar(ctx, 26, 42, 244, 18, p.hp / p.maxHp, p.hp > 30 ? '#e5484d' : '#ff2222', `HP ${Math.ceil(p.hp)}`);
  bar(ctx, 26, 66, 244, 18, p.hunger / p.maxHunger, '#f5a623', `Hunger ${Math.ceil(p.hunger)}`);

  // --- top-right: clock ---
  woodPanel(ctx, W - 218, 14, 204, 48);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9c4';
  ctx.textAlign = 'center';
  ctx.fillText(clockLabel(G.time, G.day), W - 116, 34);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  const body = skyBody(G.time);
  ctx.fillText(body === 'moon' ? '☾ night' : '☀ day' + (G.rain.active ? ' · rain' : ''), W - 116, 53);

  // --- objective line, top centre ---
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const obj = objectiveLine(G);
  const tw = ctx.measureText(obj).width;
  roundRect(ctx, W / 2 - tw / 2 - 12, 18, tw + 24, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText(obj, W / 2, 37);

  // --- inventory, bottom centre ---
  const lay = inventoryLayout();
  woodPanel(ctx, lay.x - 10, lay.y - 10, 8 * SLOT + 7 * GAP + 20, SLOT + 20);
  for (let i = 0; i < 8; i++) {
    const x = lay.x + i * (SLOT + GAP);
    const y = lay.y;
    roundRect(ctx, x, y, SLOT, SLOT, 8);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#a4713a';
    ctx.stroke();
    const slot = G.inv.slots[i];
    if (slot) {
      drawItemIcon(ctx, slot.id, x + 8, y + 6, 34);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 3;
      ctx.fillText(String(slot.count), x + SLOT - 5, y + SLOT - 6);
      ctx.shadowBlur = 0;
    }
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 233, 196, 0.65)';
    ctx.fillText(String(i + 1), x + SLOT / 2, y + SLOT + 11);
  }
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9c4';
  ctx.fillText('C craft · Q eat · F feed fire · hold click to gather', W / 2, H - 4);

  // --- crafting panel, right side ---
  if (G.craftOpen) {
    const panel = craftPanelLayout(G);
    woodPanel(ctx, panel.x - 12, panel.y - 34, panel.w + 24, 34 + RECIPES.length * 62 + 8);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9c4';
    ctx.textAlign = 'left';
    ctx.fillText('CRAFTING', panel.x, panel.y - 12);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#cfe8ff';
    ctx.fillText('click a recipe to craft it', panel.x + 110, panel.y - 12);
    for (const row of panel.rows) {
      const nearFire = G.nearestFire;
      const ok = canCraft(G.inv, row.recipe, nearFire);
      roundRect(ctx, row.x, row.y, row.w, row.h, 8);
      ctx.fillStyle = ok ? 'rgba(255, 233, 196, 0.14)' : 'rgba(0, 0, 0, 0.35)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = ok ? '#e8a13a' : 'rgba(255,233,196,0.25)';
      ctx.stroke();
      drawItemIcon(ctx, row.recipe.id === 'cooked' ? 'cooked' : row.recipe.id === 'campfire' ? 'torch' : row.recipe.id === 'wall' ? 'wood' : row.recipe.id, row.x + 8, row.y + 8, 36);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = ok ? '#ffe9c4' : '#b9a98c';
      ctx.textAlign = 'left';
      ctx.fillText(row.recipe.name, row.x + 52, row.y + 20);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = '#cfe8ff';
      const cost = Object.entries(row.recipe.cost)
        .map(([id, n]) => `${n} ${ITEMS[id].name}`)
        .join(' + ');
      ctx.fillText(cost + (row.recipe.needsFire && !nearFire ? ' · needs a campfire' : ''), row.x + 52, row.y + 38);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,233,196,0.7)';
      ctx.fillText(row.recipe.desc, row.x + 52, row.y + 52);
      if (!ok) {
        const owned = (row.recipe.id === 'torch' || row.recipe.id === 'axe') && hasItem(G.inv, row.recipe.id);
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = owned ? '#cfe8ff' : '#ff9a8a';
        ctx.fillText(owned ? 'owned' : 'missing', row.x + row.w - 10, row.y + 20);
        ctx.textAlign = 'left';
      }
    }
  }

  // --- floating pickup words, in world space ---
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of G.floats) {
    const sx = (f.x - G.camera.x) * G.camera.zoom;
    const sy = (f.y - G.camera.y) * G.camera.zoom - (1.4 - f.life) * 30;
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = '#000';
    ctx.fillText(f.text, sx + 1, sy + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx, sy);
  }
  ctx.globalAlpha = 1;

  // --- gather progress ring, above the resource ---
  if (p.gather) {
    const res = p.gather.res;
    const sx = (res.x - G.camera.x) * G.camera.zoom;
    const sy = (res.y - G.camera.y) * G.camera.zoom - 34;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(sx, sy, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(sx, sy, 16, -Math.PI / 2, -Math.PI / 2 + p.gather.progress * Math.PI * 2);
    ctx.stroke();
  }

  // --- banner, centre screen ---
  if (G.banner && G.elapsed < G.banner.until) {
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const bw = ctx.measureText(G.banner.text).width;
    roundRect(ctx, W / 2 - bw / 2 - 18, 200, bw + 36, 56, 12);
    ctx.fill();
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(G.banner.text, W / 2, 238);
  }

  // --- first-seconds help hint ---
  if (G.elapsed < 14) {
    ctx.globalAlpha = Math.min(1, (14 - G.elapsed) / 3);
    woodPanel(ctx, 14, H - 96, 380, 64);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9c4';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Shift run · hold click: chop, mine, pick', 28, H - 70);
    ctx.fillText('C craft a campfire before nightfall · Q eat berries', 28, H - 48);
    ctx.globalAlpha = 1;
  }

  // --- refuel hint near a dying fire ---
  if (G.nearFireLow) {
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    ctx.fillText('Press F to feed the fire with wood', W / 2, H - 84);
    ctx.shadowBlur = 0;
  }

  // --- hurt flash and low-health vignette ---
  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(229, 72, 77, ${Math.min(0.35, p.hurtFlash * 0.3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (p.hp > 0 && p.hp < 30) {
    const pulse = 0.12 + 0.08 * Math.sin(G.elapsed * 4);
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.75);
    grad.addColorStop(0, 'rgba(180, 0, 0, 0)');
    grad.addColorStop(1, `rgba(180, 0, 0, ${pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.restore();
}
