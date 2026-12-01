// Wolves: the night threat. They stalk in from the dark edge of the island,
// close on the castaway, and shy away from firelight. A torch holds them at
// arm's length; a campfire holds them much further. Without light they bite.

import { isWalkable } from './world.js';

const WOLF_SPEED = 96;
const WOLF_HP = 30;
const BITE_DAMAGE = 12;
const BITE_RANGE = 36;
const FIRE_REPEL = 250;
const TORCH_REPEL = 130;

/** Fresh wolf state. */
export function spawnWolf(G, x, y) {
  const wolf = {
    x,
    y,
    hp: WOLF_HP,
    maxHp: WOLF_HP,
    attackCd: 0,
    hitFlash: 0,
    stagger: 0,
    phase: Math.random() * Math.PI * 2,
    growled: false,
  };
  G.wolves.push(wolf);
  return wolf;
}

/** Drop a wolf on the island edge, far from the player, for the night. */
export function spawnWolfAtEdge(G) {
  const p = G.player;
  const w = G.world;
  for (let tries = 0; tries < 20; tries++) {
    const angle = Math.random() * Math.PI * 2;
    const r = (Math.min(w.cols, w.rows) / 2 - 4) * w.tile;
    const x = (w.cols / 2) * w.tile + Math.cos(angle) * r;
    const y = (w.rows / 2) * w.tile + Math.sin(angle) * r;
    if (!isWalkable(w, x, y)) continue;
    if (Math.hypot(x - p.x, y - p.y) < 500) continue;
    return spawnWolf(G, x, y);
  }
  return null;
}

/** Closest wolf within maxDist pixels of a point, or null. */
export function nearestWolf(G, x, y, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const wolf of G.wolves) {
    const dx = wolf.x - x;
    const dy = wolf.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = wolf;
    }
  }
  return best;
}

/** One frame of every wolf: stalk, shy from fire, bite, chew walls. */
export function updateWolves(G, dt) {
  const p = G.player;
  const hasTorch = G.inv.slots.some((s) => s && s.id === 'torch');

  // Spawn while it is night: more wolves as the days pass, never a flood.
  if (G.night && G.wolves.length < Math.min(2 + G.day, 6)) {
    G.spawnTimer -= dt;
    if (G.spawnTimer <= 0) {
      G.spawnTimer = 6;
      const wolf = spawnWolfAtEdge(G);
      if (wolf) {
        G.audio.growl();
        addWolfFloat(G, wolf.x, wolf.y - 30, 'A wolf howls...', '#ff9a8a');
      }
    }
  }

  for (const wolf of [...G.wolves]) {
    if (wolf.attackCd > 0) wolf.attackCd -= dt;
    if (wolf.hitFlash > 0) wolf.hitFlash -= dt;
    if (wolf.stagger > 0) {
      wolf.stagger -= dt;
      continue;
    }
    wolf.phase += dt * 9;

    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const dist = Math.max(1, Math.hypot(dx, dy));

    // Firelight repels: the nearest lit campfire pushes wolves out to its
    // edge, and a carried torch keeps a smaller bubble around the player.
    let repelX = 0;
    let repelY = 0;
    let repelled = false;
    for (const fire of G.world.fires) {
      if (!fire.lit) continue;
      const fdx = wolf.x - fire.x;
      const fdy = wolf.y - fire.y;
      const fd = Math.hypot(fdx, fdy);
      if (fd < FIRE_REPEL) {
        repelX += (fdx / Math.max(1, fd)) * (FIRE_REPEL - fd);
        repelY += (fdy / Math.max(1, fd)) * (FIRE_REPEL - fd);
        repelled = true;
      }
    }
    if (hasTorch && dist < TORCH_REPEL) {
      repelX += (dx / dist) * -1 * (TORCH_REPEL - dist);
      repelY += (dy / dist) * -1 * (TORCH_REPEL - dist);
      repelled = true;
    }

    let mx;
    let my;
    if (repelled) {
      const rl = Math.max(1, Math.hypot(repelX, repelY));
      mx = repelX / rl;
      my = repelY / rl;
    } else {
      mx = dx / dist;
      my = dy / dist;
    }

    // Walls block: a wolf pressed against one chews it instead of passing.
    let blocked = false;
    for (const wall of G.world.walls) {
      if (Math.hypot(wolf.x - wall.x, wolf.y - wall.y) < 40) {
        blocked = true;
        if (wolf.attackCd <= 0) {
          wolf.attackCd = 1.4;
          wall.hp -= 8;
          G.audio.wallHit();
          if (wall.hp <= 0) {
            const i = G.world.walls.indexOf(wall);
            if (i >= 0) G.world.walls.splice(i, 1);
          }
        }
        break;
      }
    }

    if (!blocked) {
      const nx = wolf.x + mx * WOLF_SPEED * dt;
      const ny = wolf.y + my * WOLF_SPEED * dt;
      if (isWalkable(G.world, nx, ny)) {
        wolf.x = nx;
        wolf.y = ny;
      } else if (isWalkable(G.world, nx, wolf.y)) {
        wolf.x = nx;
      } else if (isWalkable(G.world, wolf.x, ny)) {
        wolf.y = ny;
      }
    }

    // The bite: close, off cooldown, and not held back by firelight.
    if (dist < BITE_RANGE && wolf.attackCd <= 0 && !repelled) {
      wolf.attackCd = 1.2;
      p.hp = Math.max(0, p.hp - BITE_DAMAGE);
      p.hurtFlash = 1;
      const kb = 220;
      p.x += (dx / dist) * -kb * dt * 3;
      p.y += (dy / dist) * -kb * dt * 3;
      G.audio.hurt();
      G.audio.growl();
      addWolfFloat(G, p.x, p.y - 34, `-${BITE_DAMAGE} HP`, '#ff6a5a');
    }
  }
}

/** Floating text above a wolf, drawn by the HUD. */
function addWolfFloat(G, x, y, text, color) {
  G.floats.push({ x, y, text, color, life: 1.8 });
  if (G.floats.length > 24) G.floats.shift();
}
