// SUITFALL catalogue: the four suits, every card, and the three Keepers.
// A card's suit is its row: playing it wakes that row (+1 level, +1 damage for
// that suit all battle). Chaining a different suit than your last card builds
// the combo chain; waking all four suits in one battle fires the Suitfall nova.

export const VIEW = { width: 1280, height: 720 };
export const PLAYER_MAX_HP = 38;
export const ENERGY_PER_TURN = 3;
export const HAND_SIZE = 5;
export const MAX_HAND = 8;
export const SUITFALL_NOVA_DAMAGE = 12;
export const BEST_KEY = 'suitfall-best-score';

export const SUITS = [
  { id: 'ember', name: 'EMBER', glyph: '♥', color: '#ff5a4e', dark: '#7e1d16', motto: 'burns harder' },
  { id: 'tide', name: 'TIDE', glyph: '♦', color: '#39c2ff', dark: '#14506e', motto: 'draws and flows' },
  { id: 'thorn', name: 'THORN', glyph: '♣', color: '#5ee08a', dark: '#1d5c35', motto: 'guards and poisons' },
  { id: 'star', name: 'STAR', glyph: '♠', color: '#c792ff', dark: '#4b2a75', motto: 'pierces shield' },
];
export const suitById = (id) => SUITS.find((s) => s.id === id);

// Effect amounts may combine on one card; world.js resolves them, render.js icons them.
export const CARDS = {
  emberJab:    { name: 'Ember Jab',    suit: 'ember', cost: 1, rarity: 'common', damage: 6,  text: 'Deal 6' },
  flameLash:   { name: 'Flame Lash',   suit: 'ember', cost: 2, rarity: 'common', damage: 11, text: 'Deal 11' },
  cinderGuard: { name: 'Cinder Guard', suit: 'ember', cost: 1, rarity: 'common', damage: 3, block: 7, text: 'Deal 3 · Block 7' },
  phoenixRite: { name: 'Phoenix Rite', suit: 'ember', cost: 3, rarity: 'rare',   damage: 15, heal: 4, text: 'Deal 15 · Heal 4' },
  tideCut:     { name: 'Tide Cut',     suit: 'tide',  cost: 1, rarity: 'common', damage: 5, draw: 1, text: 'Deal 5 · Draw 1' },
  mistVeil:    { name: 'Mist Veil',    suit: 'tide',  cost: 1, rarity: 'common', block: 9, text: 'Block 9' },
  riptide:     { name: 'Riptide',      suit: 'tide',  cost: 2, rarity: 'common', damage: 9, energy: 1, text: 'Deal 9 · +1 Energy' },
  deepCurrent: { name: 'Deep Current', suit: 'tide',  cost: 0, rarity: 'rare',   draw: 2, text: 'Draw 2 · free' },
  thornBite:   { name: 'Thorn Bite',   suit: 'thorn', cost: 1, rarity: 'common', damage: 7, text: 'Deal 7 · +4@Lv≥2' },
  briarWall:   { name: 'Briar Wall',   suit: 'thorn', cost: 2, rarity: 'common', block: 14, text: 'Block 14' },
  venomSeed:   { name: 'Venom Seed',   suit: 'thorn', cost: 1, rarity: 'common', poison: 3, text: 'Poison 3 / turn' },
  wildGrowth:  { name: 'Wild Growth',  suit: 'thorn', cost: 2, rarity: 'rare',   heal: 6, block: 6, text: 'Heal 6 · Block 6' },
  starBolt:    { name: 'Star Bolt',    suit: 'star',  cost: 1, rarity: 'common', damage: 6, pierce: true, text: 'Deal 6 · Pierce' },
  fateDraw:    { name: 'Fate Draw',    suit: 'star',  cost: 1, rarity: 'common', draw: 2, text: 'Draw 2' },
  eclipse:     { name: 'Eclipse',      suit: 'star',  cost: 2, rarity: 'common', damage: 8, weaken: 4, text: 'Deal 8 · Weaken −4' },
  novaSigil:   { name: 'Nova Sigil',   suit: 'star',  cost: 3, rarity: 'rare',   damage: 18, text: 'Deal 18' },
  crownFall:   { name: 'Crownfall',    suit: 'star',  cost: 2, rarity: 'rare',   damage: 4, perSuit: 4, text: 'Deal 4 +4/awake suit' },
  emberStorm:  { name: 'Ember Storm',  suit: 'ember', cost: 2, rarity: 'rare',   damage: 8, draw: 1, text: 'Deal 8 · Draw 1' },
  tideAegis:   { name: 'Tide Aegis',   suit: 'tide',  cost: 2, rarity: 'rare',   block: 10, draw: 1, text: 'Block 10 · Draw 1' },
  thornCrown:  { name: 'Thorn Crown',  suit: 'thorn', cost: 3, rarity: 'rare',   damage: 10, poison: 3, text: 'Deal 10 · Poison 3' },
};

export const STARTER_DECK = [
  'emberJab', 'emberJab', 'flameLash', 'cinderGuard',
  'tideCut', 'tideCut', 'mistVeil', 'riptide',
  'thornBite', 'thornBite', 'briarWall', 'venomSeed',
  'starBolt', 'starBolt', 'fateDraw', 'eclipse',
];
export const DRAFT_POOL = [
  'phoenixRite', 'deepCurrent', 'wildGrowth', 'novaSigil', 'crownFall',
  'emberStorm', 'tideAegis', 'thornCrown', 'flameLash', 'briarWall', 'riptide', 'eclipse',
];

// Relics: drafted between gates instead of a card or a mend (chooseDraft 4).
// Each one is a real, permanent rule change for the rest of the run.
export const RELICS = {
  emberHeart: { name: 'Ember Heart', icon: '♥', color: '#ff5a4e', text: 'Chain bonus +1 damage' },
  tideCharm:  { name: 'Tide Charm',  icon: '♦', color: '#39c2ff', text: '+1 Energy on turn 1 of each gate' },
  thornAegis: { name: 'Thorn Aegis', icon: '♣', color: '#5ee08a', text: 'Start each gate with +8 Block' },
  starLens:   { name: 'Star Lens',   icon: '♠', color: '#c792ff', text: 'Suitfall nova deals +6 damage' },
  gildedRow:  { name: 'Gilded Row',  icon: '✦', color: '#e8b64c', text: 'Heal 3 whenever a gate breaks' },
  venomVial:  { name: 'Venom Vial',  icon: '☠', color: '#9fe870', text: 'Poison ticks for +1 each turn' },
};

// intent cycle entries: {kind:'attack'|'shield'|'charge'|'drain', amount, label}
export const KEEPERS = [
  {
    name: 'BRAMBLE WARDEN', title: 'Keeper of the First Gate', hp: 44, hue: '#5ee08a', dark: '#12351f',
    quote: '“Every row you wake, I prune.”',
    intents: [
      { kind: 'attack', amount: 7, label: 'Thorn Swipe' },
      { kind: 'attack', amount: 9, label: 'Briar Lash' },
      { kind: 'shield', amount: 10, label: 'Bark Shield' },
      { kind: 'attack', amount: 12, label: 'Root Crush' },
    ],
  },
  {
    name: 'DROWNED ORACLE', title: 'Keeper of the Second Gate', hp: 60, hue: '#39c2ff', dark: '#0d2f45',
    quote: '“I have seen your hand. All of it.”',
    intents: [
      { kind: 'attack', amount: 9, label: 'Cold Prophecy' },
      { kind: 'shield', amount: 14, label: 'Tide Mantle' },
      { kind: 'attack', amount: 13, label: 'Drowning Verse' },
      { kind: 'drain', amount: 6, label: 'Siphon Fate' },
      { kind: 'attack', amount: 15, label: 'Final Tide' },
    ],
  },
  {
    name: 'ECLIPSE KEEPER', title: 'Keeper of the Last Gate', hp: 80, hue: '#c792ff', dark: '#2a1747',
    quote: '“Wake all four suits. I dare you.”',
    intents: [
      { kind: 'attack', amount: 11, label: 'Umbral Cut' },
      { kind: 'charge', amount: 0, label: 'Gathering Dark' },
      { kind: 'attack', amount: 20, label: 'ECLIPSE FALLS' },
      { kind: 'shield', amount: 18, label: 'Night Aegis' },
      { kind: 'attack', amount: 14, label: 'Starless Rain' },
    ],
  },
];
