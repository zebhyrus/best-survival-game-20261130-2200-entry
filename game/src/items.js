// Inventory and crafting: eight slots, stackable resources, and the five
// recipes that turn gathering into survival. Wood is the contested
// resource: fire, walls and the axe all want it.

/** What each carried thing is, for the HUD icons and the recipes. */
export const ITEMS = {
  wood: { name: 'Wood', color: '#8a5a2b', dark: '#5e3a17' },
  stone: { name: 'Stone', color: '#9aa0a8', dark: '#6b7078' },
  fiber: { name: 'Fiber', color: '#7fae4c', dark: '#4d7a26' },
  berry: { name: 'Berry', color: '#d6455a', dark: '#93273a' },
  cooked: { name: 'Roast Berry', color: '#b06a28', dark: '#7a4512' },
  torch: { name: 'Torch', color: '#e8a13a', dark: '#9c6214' },
  axe: { name: 'Stone Axe', color: '#b9c0c8', dark: '#6b7078' },
};

/** Eight empty slots. A slot is null or { id, count }. */
export function createInventory() {
  return { slots: [null, null, null, null, null, null, null, null] };
}

export const MAX_STACK = 99;

/** Add n of an item, stacking first; returns how many did not fit. */
export function addItem(inv, id, n) {
  let left = n;
  for (const slot of inv.slots) {
    if (left <= 0) break;
    if (slot && slot.id === id && slot.count < MAX_STACK) {
      const take = Math.min(left, MAX_STACK - slot.count);
      slot.count += take;
      left -= take;
    }
  }
  for (let i = 0; i < inv.slots.length && left > 0; i++) {
    if (!inv.slots[i]) {
      const take = Math.min(left, MAX_STACK);
      inv.slots[i] = { id, count: take };
      left -= take;
    }
  }
  return left;
}

/** How many of an item the inventory holds. */
export function countOf(inv, id) {
  let total = 0;
  for (const slot of inv.slots) {
    if (slot && slot.id === id) total += slot.count;
  }
  return total;
}

/** True when the inventory holds at least n of every cost entry. */
export function hasCost(inv, cost) {
  return Object.entries(cost).every(([id, n]) => countOf(inv, id) >= n);
}

/** Remove n of an item; returns false when there is not enough. */
export function removeItem(inv, id, n) {
  if (countOf(inv, id) < n) return false;
  let left = n;
  for (let i = 0; i < inv.slots.length && left > 0; i++) {
    const slot = inv.slots[i];
    if (!slot || slot.id !== id) continue;
    const take = Math.min(left, slot.count);
    slot.count -= take;
    left -= take;
    if (slot.count <= 0) inv.slots[i] = null;
  }
  return true;
}

/** True when the player owns a crafted tool. */
export function hasItem(inv, id) {
  return countOf(inv, id) > 0;
}

/**
 * The recipes. A campfire gives light, warmth, cooking and a circle wolves
 * will not enter. A torch is portable light. The axe gathers twice as fast
 * and hits twice as hard. A wall blocks wolves. Berries roast only beside
 * a lit campfire, and a roast berry feeds far more than a raw one.
 */
export const RECIPES = [
  { id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, needsFire: false, desc: 'Light, warmth, cooking. Wolves keep away.' },
  { id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 }, needsFire: false, desc: 'Portable light that keeps wolves at arm\u2019s length.' },
  { id: 'axe', name: 'Stone Axe', cost: { wood: 3, stone: 2 }, needsFire: false, desc: 'Gather twice as fast, hit twice as hard.' },
  { id: 'wall', name: 'Wooden Wall', cost: { wood: 4 }, needsFire: false, desc: 'A barricade wolves must chew through.' },
  { id: 'cooked', name: 'Roast Berries', cost: { berry: 1 }, needsFire: true, desc: 'Cook by a campfire: +45 hunger, not +15.' },
];

/** True when the recipe can be crafted right now. */
export function canCraft(inv, recipe, nearFire) {
  if (!hasCost(inv, recipe.cost)) return false;
  if (recipe.needsFire && !nearFire) return false;
  if (recipe.id === 'torch' && hasItem(inv, 'torch')) return false;
  if (recipe.id === 'axe' && hasItem(inv, 'axe')) return false;
  return true;
}

/**
 * Pay the cost and produce the recipe's result. Campfires and walls are
 * placed in the world by the caller; the rest lands in the inventory.
 * Returns the produced item id, or null when it cannot be crafted.
 */
export function craft(inv, recipe, nearFire) {
  if (!canCraft(inv, recipe, nearFire)) return null;
  for (const [id, n] of Object.entries(recipe.cost)) removeItem(inv, id, n);
  if (recipe.id === 'cooked') {
    addItem(inv, 'cooked', 1);
    return 'cooked';
  }
  if (recipe.id === 'campfire' || recipe.id === 'wall') return recipe.id;
  addItem(inv, recipe.id, 1);
  return recipe.id;
}

/**
 * Eat the best food in the bag: a roast berry first, else a raw berry.
 * Returns the hunger restored, 0 when there is nothing to eat.
 */
export function eatFood(inv) {
  if (removeItem(inv, 'cooked', 1)) return 45;
  if (removeItem(inv, 'berry', 1)) return 15;
  return 0;
}
