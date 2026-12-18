// SUITFALL rules: a run is three Keeper duels with a card draft between gates.
// Pure state transitions (no DOM, no timers) so shots.js can stage real frames
// and main.js only forwards input. Screens: title -> battle -> draft -> battle
// -> ... -> win | loss. The last suit you played, the combo chain, the four
// suit-row levels and the Keeper's telegraphed intent are the whole engine.

import {
  CARDS, DRAFT_POOL, ENERGY_PER_TURN, HAND_SIZE, KEEPERS, MAX_HAND,
  PLAYER_MAX_HP, RELICS, STARTER_DECK, SUITS, SUITFALL_NOVA_DAMAGE,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BATTLE = 'battle';
export const SCREEN_DRAFT = 'draft';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSS = 'loss';

let nextUid = 1;
const makeCard = (id) => ({ uid: nextUid++, id, ...CARDS[id] });

export function createRun(random) {
  const state = {
    screen: SCREEN_TITLE,
    gate: 0,               // index into KEEPERS
    turn: 1,
    score: 0,
    playerHp: PLAYER_MAX_HP,
    playerMaxHp: PLAYER_MAX_HP,
    block: 0,
    energy: ENERGY_PER_TURN,
    deck: [],              // card ids the run owns (grows at drafts)
    drawPile: [], hand: [], discardPile: [],
    rows: { ember: 0, tide: 0, thorn: 0, star: 0 },  // suit-row wake levels
    lastSuit: null,
    chain: 0,              // consecutive different-suit plays this turn
    suitsAwakened: new Set(),
    novaFired: false,
    lastPlayed: null,      // card object most recently played (render: played-card zone)
    novaTtl: 0,            // seconds of nova-burst animation left (render only)
    keeper: null,          // {def, hp, maxHp, shield, poison, weaken, intentIndex, hand}
    draftChoices: [],
    relics: [],            // relic ids owned (drafted between gates)
    draftRelic: null,      // relic id on offer at the current draft
    log: [],
    banner: '',            // big centre announcement ("SUITFALL!", "GATE BROKEN")
    bannerTtl: 0,
    floaters: [],          // {text, color, x, y, ttl} damage numbers for render
    shake: 0,
    stats: { cardsPlayed: 0, damageDealt: 0, bestChain: 0, novas: 0, gatesBroken: 0 },
    message: 'Press Enter or click to begin the duel.',
  };

  function log(text) {
    state.log.push(text);
    if (state.log.length > 6) state.log.shift();
  }
  function announce(text) { state.banner = text; state.bannerTtl = 2.2; }
  function floater(text, color, x = 640, y = 210) {
    state.floaters.push({ text, color, x: x + (random.next() * 90 - 45), y, ttl: 1.4 });
  }

  function drawCards(count) {
    for (let i = 0; i < count; i += 1) {
      if (state.hand.length >= MAX_HAND) return;
      if (state.drawPile.length === 0) {
        if (state.discardPile.length === 0) return;
        state.drawPile = random.shuffle(state.discardPile.splice(0));
        log('Discard reshuffled into the deck.');
      }
      state.hand.push(state.drawPile.pop());
    }
  }

  function startBattle(gate) {
    state.gate = gate;
    state.screen = SCREEN_BATTLE;
    state.turn = 1;
    state.block = state.relics.includes('thornAegis') ? 8 : 0;
    state.energy = ENERGY_PER_TURN + (state.relics.includes('tideCharm') ? 1 : 0);
    state.rows = { ember: 0, tide: 0, thorn: 0, star: 0 };
    state.lastSuit = null;
    state.chain = 0;
    state.suitsAwakened = new Set();
    state.novaFired = false;
    state.lastPlayed = null;
    state.novaTtl = 0;
    state.floaters = []; // no damage numbers bleeding into the next gate
    const def = KEEPERS[gate];
    state.keeper = {
      def, hp: def.hp, maxHp: def.hp, shield: 0, poison: 0, weaken: 0, intentIndex: 0,
      hand: 4 + gate, // the Keeper's own face-down hand: plays 1 card per turn
    };
    state.drawPile = random.shuffle(state.deck.map(makeCard));
    state.hand = [];
    state.discardPile = [];
    drawCards(HAND_SIZE);
    log(`${def.name} bars Gate ${gate + 1}. ${def.quote}`);
    state.message = `Gate ${gate + 1}: break the ${def.name}. Play cards, then End Turn (Space).`;
  }

  function startRun() {
    state.score = 0;
    state.playerHp = state.playerMaxHp;
    state.deck = [...STARTER_DECK];
    state.relics = [];
    state.draftRelic = null;
    state.log = [];
    state.stats = { cardsPlayed: 0, damageDealt: 0, bestChain: 0, novas: 0, gatesBroken: 0 };
    startBattle(0);
    announce('GATE 1 — BRAMBLE WARDEN');
  }

  function currentIntent() {
    const k = state.keeper;
    return k.def.intents[k.intentIndex % k.def.intents.length];
  }
  function nextIntent() {
    const k = state.keeper;
    return k.def.intents[(k.intentIndex + 1) % k.def.intents.length];
  }

  // Damage to the Keeper: Shield absorbs first unless the card pierces.
  function damageKeeper(amount, { pierce = false, source = '' } = {}) {
    const k = state.keeper;
    let remaining = amount;
    if (!pierce && k.shield > 0) {
      const absorbed = Math.min(k.shield, remaining);
      k.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) floater(`🛡 −${absorbed}`, '#9fd8ff', 640, 66);
    }
    if (remaining > 0) {
      k.hp -= remaining;
      state.stats.damageDealt += remaining;
      state.score += remaining * 10;
      floater(`−${remaining}`, '#ffd166', 640, 66);
      state.shake = Math.min(10, 3 + remaining * 0.4);
    }
    if (source) log(source);
    if (k.hp <= 0) gateBroken();
  }

  function gateBroken() {
    const k = state.keeper;
    k.hp = 0;
    state.floaters = []; // draft/win screens start clean
    state.stats.gatesBroken += 1;
    state.score += 500 + state.gate * 250;
    if (state.relics.includes('gildedRow')) {
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 3);
      log('Gilded Row mends you +3 HP.');
    }
    log(`${k.def.name} breaks! +${500 + state.gate * 250} score.`);
    if (state.gate >= KEEPERS.length - 1) {
      state.screen = SCREEN_WIN;
      state.score += state.playerHp * 25;
      announce('ALL GATES BROKEN');
      state.message = 'Victory! Every Keeper has fallen.';
    } else {
      // Draft: three distinct cards, or mend instead (handled in chooseDraft).
      const pool = random.shuffle([...DRAFT_POOL]);
      state.draftChoices = pool.slice(0, 3).map(makeCard);
      const relicPool = random.shuffle(Object.keys(RELICS).filter((id) => !state.relics.includes(id)));
      state.draftRelic = relicPool[0] ?? null;
      state.screen = SCREEN_DRAFT;
      announce(`GATE ${state.gate + 1} BROKEN`);
      state.message = 'Draft a card (1–3), mend +10 HP (4), or take the relic (5).';
    }
  }

  function chooseDraft(index) {
    if (state.screen !== SCREEN_DRAFT) return false;
    if (index === 4) {
      if (!state.draftRelic) return false;
      state.relics.push(state.draftRelic);
      log(`Relic taken: ${RELICS[state.draftRelic].name} — ${RELICS[state.draftRelic].text}.`);
    } else if (index === 3) {
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 10);
      log('You mend +10 HP instead of drafting.');
    } else {
      const card = state.draftChoices[index];
      if (!card) return false;
      state.deck.push(card.id);
      log(`${card.name} joins your deck (${state.deck.length} cards).`);
    }
    state.draftChoices = [];
    state.draftRelic = null;
    startBattle(state.gate + 1);
    announce(`GATE ${state.gate + 1} — ${KEEPERS[state.gate].name}`);
    return true;
  }

  // The heart of the game: pay energy, wake the suit row, resolve the card,
  // grow or break the combo chain, and check for the four-suit Suitfall nova.
  function playCard(handIndex) {
    if (state.screen !== SCREEN_BATTLE) return false;
    const card = state.hand[handIndex];
    if (!card || card.cost > state.energy) {
      if (card) state.message = `Not enough Energy for ${card.name} (costs ${card.cost}).`;
      return false;
    }
    state.hand.splice(handIndex, 1);
    state.lastPlayed = card; // shown in the table's played-card zone
    // The played card reaches the discard only after it resolves, so a draw
    // effect can never reshuffle and redraw the very card being played.
    state.energy -= card.cost;
    state.stats.cardsPlayed += 1;

    const wasAwakened = state.suitsAwakened.has(card.suit);
    state.rows[card.suit] += 1;
    state.suitsAwakened.add(card.suit);
    if (state.lastSuit && state.lastSuit !== card.suit) state.chain += 1;
    else if (state.lastSuit === card.suit) state.chain = 0;
    state.lastSuit = card.suit;
    state.stats.bestChain = Math.max(state.stats.bestChain, state.chain);
    const chainBonus = state.chain >= 2 ? state.chain + (state.relics.includes('emberHeart') ? 1 : 0) : 0; // chain 2+ adds damage

    if (card.damage) {
      let amount = card.damage + (state.rows[card.suit] - 1) + chainBonus;
      if (card.id === 'thornBite' && state.rows.thorn >= 2) amount += 4;
      if (card.perSuit) amount += card.perSuit * state.suitsAwakened.size;
      const notes = [];
      if (state.rows[card.suit] > 1) notes.push(`row +${state.rows[card.suit] - 1}`);
      if (chainBonus) notes.push(`chain ×${state.chain} +${chainBonus}`);
      log(`${card.name} hits for ${amount}${notes.length ? ` (${notes.join(', ')})` : ''}.`);
      damageKeeper(amount, { pierce: !!card.pierce });
      // No early return on a killing blow: the rest of the card (heal, draw,
      // poison) still resolves exactly as its text promises.
    }
    if (card.block) { state.block += card.block; floater(`+${card.block} Block`, '#9fd8ff', 185, 462); }
    if (card.heal) {
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + card.heal);
      floater(`+${card.heal} HP`, '#5ee08a', 185, 462);
    }
    if (card.poison) { state.keeper.poison += card.poison; log(`Poison ${card.poison} seeps in (total ${state.keeper.poison}).`); }
    if (card.weaken) { state.keeper.weaken += card.weaken; log(`Intent weakened by ${card.weaken}.`); }
    if (card.energy) state.energy += card.energy;
    if (card.draw) drawCards(card.draw);
    if (!card.damage) log(`${card.name} — ${card.text}`);
    if (!wasAwakened) log(`${card.suit.toUpperCase()} row wakes! (${state.suitsAwakened.size}/4 suits)`);
    state.discardPile.push(card);

    if (state.screen === SCREEN_BATTLE && state.suitsAwakened.size === 4 && !state.novaFired) {
      state.novaFired = true;
      state.novaTtl = 1.8; // burst animation on the table (render only)
      state.stats.novas += 1;
      state.score += 300;
      announce('✦ SUITFALL! ✦');
      const novaDamage = SUITFALL_NOVA_DAMAGE + (state.relics.includes('starLens') ? 6 : 0);
      log(`All four suits awake — Suitfall nova deals ${novaDamage}!`);
      damageKeeper(novaDamage, { pierce: true });
    }
    // Only in battle: on draft/win the gateBroken message must survive.
    if (state.screen === SCREEN_BATTLE) state.message = 'Play another card, or End Turn (Space).';
    else state.floaters = []; // heal/block floaters from the killing card too
    return true;
  }

  function hurtPlayer(amount, label) {
    const absorbed = Math.min(state.block, amount);
    state.block -= absorbed;
    const through = amount - absorbed;
    if (through > 0) state.playerHp -= through;
    floater(through > 0 ? `−${through} HP` : 'Blocked!', through > 0 ? '#ff5a4e' : '#9fd8ff', 185, 462);
    log(`${label} hits for ${amount}${absorbed ? ` (${absorbed} blocked)` : ''}.`);
    if (state.playerHp <= 0) {
      state.playerHp = 0;
      state.screen = SCREEN_LOSS;
      announce('THE KEEPER PREVAILS');
      state.message = 'Defeat. The gates stay shut — this time.';
    }
    return through;
  }

  // Keeper acts on its telegraphed intent, poison ticks, then a fresh turn.
  function endTurn() {
    if (state.screen !== SCREEN_BATTLE) return false;
    const k = state.keeper;
    if (k.poison > 0) {
      const tick = k.poison + (state.relics.includes('venomVial') ? 1 : 0);
      log(`Poison ticks for ${tick}.`);
      damageKeeper(tick, { pierce: true });
      k.poison = Math.max(0, k.poison - 1);
      if (state.screen !== SCREEN_BATTLE) return true;
    }
    const intent = currentIntent();
    // The Keeper plays one card from its face-down hand; shield/charge plays
    // draw back up, attacks run the hand down until it reshuffles.
    k.hand = Math.max(0, k.hand - 1);
    if (intent.kind === 'shield') k.hand = Math.min(7, k.hand + 1);
    if (intent.kind === 'charge') k.hand = Math.min(7, k.hand + 2);
    const reshuffled = k.hand === 0;
    if (reshuffled) k.hand = 4;
    log(`${k.def.name} plays ${intent.label} from its hand (${k.hand} left).`);
    if (reshuffled) log('The Keeper reshuffles its discard — hand back to 4.');
    if (intent.kind === 'attack') {
      hurtPlayer(Math.max(0, intent.amount - k.weaken), intent.label);
      k.weaken = 0; // weaken is spent by the hit it softened
    } else if (intent.kind === 'shield') {
      k.shield += intent.amount;
      log(`${k.def.name} raises ${intent.label}: +${intent.amount} Shield.`);
      floater(`+${intent.amount} Shield`, '#9fd8ff', 640, 66);
      // weaken survives a non-attack intent and softens the next hit instead
    } else if (intent.kind === 'drain') {
      const drained = hurtPlayer(Math.max(0, intent.amount - k.weaken), intent.label);
      k.weaken = 0;
      if (state.screen === SCREEN_BATTLE && drained > 0) {
        // The Keeper only drinks what actually got through your Block.
        k.hp = Math.min(k.maxHp, k.hp + drained);
        log(`${k.def.name} drains back ${drained} HP.`);
      }
    } else if (intent.kind === 'charge') {
      log(`${k.def.name} gathers darkness… next intent is huge. Guard now!`);
      announce('⚠ GATHERING DARK ⚠');
    }
    k.intentIndex += 1;
    if (state.screen !== SCREEN_BATTLE) return true;

    state.discardPile.push(...state.hand.splice(0));
    state.turn += 1;
    state.energy = ENERGY_PER_TURN;
    state.block = 0;
    state.chain = 0;
    state.lastSuit = null;
    state.lastPlayed = null;
    drawCards(HAND_SIZE);
    const next = currentIntent();
    state.message = `Turn ${state.turn}. Keeper intends: ${next.label}${next.amount ? ` ${next.amount}` : ''}.`;
    return true;
  }

  // Animation clock only (banner/floaters/shake); rules never depend on it.
  function tick(dt) {
    if (state.bannerTtl > 0) state.bannerTtl -= dt;
    if (state.novaTtl > 0) state.novaTtl -= dt;
    state.floaters = state.floaters.filter((f) => (f.ttl -= dt) > 0);
    for (const f of state.floaters) f.y -= dt * 34;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  }

  return { state, startRun, startBattle, playCard, endTurn, chooseDraft, currentIntent, nextIntent, drawCards, tick, log, announce };
}

export { CARDS, KEEPERS, SUITS };
