// Screenshot scenes behind ?shot=poster|battle|draft|ends. Each scene drives
// the real rules (startRun / playCard / endTurn / chooseDraft) with a fixed
// seed, then tops up the visible state (row levels, HP, log) so the frame is
// a genuine mid-duel moment, identical on every run.
import { CARDS, KEEPERS } from './config.js';
import { createRandom } from './random.js';
import { createRun, SCREEN_DRAFT, SCREEN_LOSS, SCREEN_WIN } from './world.js';

let uid = 9000;
const card = (id) => ({ uid: uid++, id, ...CARDS[id] });

// Play the first affordable card of each suit in `suits`, ending turns as needed.
function playSuits(run, suits) {
  for (const suit of suits) {
    let guard = 0;
    while (guard++ < 8) {
      const i = run.state.hand.findIndex((c) => c.suit === suit && c.cost <= run.state.energy);
      if (i >= 0) { run.playCard(i); break; }
      run.endTurn();
      if (run.state.screen !== 'battle') return;
    }
  }
}

function battleScene(seed) {
  const run = createRun(createRandom(seed));
  run.startRun();
  // A few real turns so rows wake, poison ticks and the log fills honestly.
  playSuits(run, ['ember', 'tide', 'thorn']);
  run.endTurn();
  playSuits(run, ['star', 'ember']);
  const s = run.state;
  s.screen = 'battle'; // staging may have broken gate 1; the tableau is gate 2
  // Stage the readable mid-battle tableau: gate 2, rows lit, chain hot.
  s.gate = 1;
  s.turn = 3; // intentIndex 2 (Drowning Verse) is the turn-3 intent
  s.playerHp = 27;
  s.block = 9; // Mist Veil played this turn, exactly covering the 9 incoming
  s.energy = 0; // Mist Veil + Thorn Bite + Star Bolt spent all 3 energy
  s.score = 1960; // 86 dmg x10 + gate 500 + 2 novas x300, per world.js scoring
  s.rows = { ember: 3, tide: 2, thorn: 2, star: 1 }; // 8 plays this gate
  s.suitsAwakened = new Set(['ember', 'tide', 'thorn', 'star']);
  s.novaFired = true;
  s.chain = 2; // tide -> thorn -> star this turn (chain 3 needs a 0-cost card)
  s.lastSuit = 'star';
  // 11 played at gate 1 + 8 here; damage 44 + (60-18); nova here is the 2nd
  s.stats = { cardsPlayed: 19, damageDealt: 86, bestChain: 2, novas: 2, gatesBroken: 1 };
  s.keeper.def = KEEPERS[1];
  s.keeper.hp = 18; // nova 18 + Star Bolt 9 + 15 earlier gate-2 damage
  s.keeper.maxHp = 60;
  s.keeper.shield = 8;
  s.keeper.poison = 2;
  s.keeper.intentIndex = 2; // Drowning Verse 13, weakened by Eclipse (−4) to 9
  s.keeper.hand = 4; // started at 5, played 1 card from its hand last turn
  s.keeper.weaken = 4;
  s.relics = ['emberHeart', 'starLens']; // drafted at gate 1 + carried in
  // Hand + draw + discard are exactly the 16-card starter deck (the draft
  // took the Star Lens relic, not a card): 4 cards of each suit in total.
  s.hand = ['flameLash', 'tideCut', 'thornBite', 'starBolt', 'emberJab', 'cinderGuard'].map(card);
  s.drawPile = ['emberJab', 'riptide', 'briarWall', 'fateDraw', 'tideCut'].map(card);
  s.discardPile = ['mistVeil', 'thornBite', 'starBolt', 'venomSeed', 'eclipse'].map(card);
  s.log = [
    'Poison 3 seeps in (total 3).',
    'Mist Veil — Block 9',
    'Thorn Bite hits for 8 (row +1).',
    'Star Bolt hits for 9 (chain ×2 +3).', // 6 + chain 2 + Ember Heart 1
    'All four suits awake — Suitfall nova deals 18!', // 12 + Star Lens +6
  ];
  s.message = 'Chain ×2 is hot (+3 with Ember Heart). Guard — 9 incoming, weakened!';
  s.banner = '';
  s.bannerTtl = 0;
  s.lastPlayed = card('starBolt'); // the card in the played zone = the log's last hit
  s.novaTtl = 1.5; // nova burst still flaring on the table
  s.floaters = [
    { text: '−18', color: '#c792ff', x: 532, y: 56, ttl: 1.2 },
    { text: '−9', color: '#ffd166', x: 782, y: 58, ttl: 1.2 },
  ];
  return run;
}

function draftScene(seed) {
  const run = createRun(createRandom(seed));
  run.startRun();
  const s = run.state;
  s.screen = SCREEN_DRAFT;
  s.gate = 0;
  s.playerHp = 30; // battle shot: 27 after gate-2 hits through Block
  s.score = 1240; // 44 dmg x10 + gate 500 + nova 300
  s.deck = [...s.deck];
  s.draftChoices = ['phoenixRite', 'deepCurrent', 'thornCrown'].map(card);
  s.draftRelic = 'starLens'; // taking it leads to the battle shot's two relics
  s.relics = ['emberHeart'];
  s.stats = { cardsPlayed: 11, damageDealt: 44, bestChain: 2, novas: 1, gatesBroken: 1 };
  s.banner = '';
  s.bannerTtl = 0;
  return run;
}

function endScene(seed, win) {
  const run = createRun(createRandom(seed));
  run.startRun();
  const s = run.state;
  s.screen = win ? SCREEN_WIN : SCREEN_LOSS;
  s.gate = win ? 2 : 1;
  s.score = win ? 5415 : 1770; // win: 184x10 + gates 2250 + novas 900 + 17 HP x25; loss: 97x10 + 500 + 300
  s.playerHp = win ? 17 : 0;
  // Best chain x2: both runs drafted relics, so the deck stayed the
  // 16-card starter with no 0-cost card to reach chain 3.
  s.stats = win
    ? { cardsPlayed: 41, damageDealt: 184, bestChain: 2, novas: 3, gatesBroken: 3 }
    : { cardsPlayed: 23, damageDealt: 97, bestChain: 2, novas: 1, gatesBroken: 1 };
  s.relics = win ? ['emberHeart', 'starLens'] : ['thornAegis'];
  s.banner = '';
  s.bannerTtl = 0;
  return run;
}

export function stageShot(name, seed) {
  if (name === 'battle') return { kind: 'run', run: battleScene(seed), hover: 3 };
  if (name === 'draft') return { kind: 'run', run: draftScene(seed), hover: 0 };
  if (name === 'ends') return { kind: 'diptych', win: endScene(seed, true), loss: endScene(seed, false) };
  const run = createRun(createRandom(seed)); // poster / title
  return { kind: 'run', run, hover: -1 };
}
