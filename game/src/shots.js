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
  s.turn = 4;
  s.playerHp = 27;
  s.block = 9;
  s.energy = 2;
  s.score = 1500; // 70 dmg x10 + gate 500 + nova 300, per world.js scoring
  s.rows = { ember: 3, tide: 2, thorn: 2, star: 1 };
  s.suitsAwakened = new Set(['ember', 'tide', 'thorn', 'star']);
  s.novaFired = true;
  s.chain = 3;
  s.lastSuit = 'star';
  s.stats = { cardsPlayed: 14, damageDealt: 70, bestChain: 3, novas: 1, gatesBroken: 1 }; // 44 + (60-34)
  s.keeper.def = KEEPERS[1];
  s.keeper.hp = 34;
  s.keeper.maxHp = 60;
  s.keeper.shield = 8;
  s.keeper.poison = 2;
  s.keeper.intentIndex = 2; // Drowning Verse 13, weakened by Eclipse (−4) to 9
  s.keeper.hand = 4; // started at 5, played 1 card from its hand last turn
  s.keeper.weaken = 4;
  s.relics = ['emberHeart', 'starLens']; // drafted at gate 1 + carried in
  s.hand = ['flameLash', 'tideCut', 'thornBite', 'starBolt', 'mistVeil', 'emberJab'].map(card);
  s.drawPile = Array.from({ length: 5 }, () => card('emberJab')); // 5 draw + 6 hand + 5 discard = 16-card deck (mended at draft)
  s.discardPile = Array.from({ length: 5 }, () => card('tideCut'));
  s.log = [
    'EMBER row wakes! (1/4 suits)',
    'Venom Seed — Poison 3 (ticks each turn).',
    'All four suits awake — Suitfall nova deals 12!',
    'Star Bolt hits for 10 (chain ×3 +4).',
  ];
  s.message = 'Chain ×3 is hot (+4 with Ember Heart). Guard — 9 incoming, weakened!';
  s.banner = '';
  s.bannerTtl = 0;
  s.floaters = [{ text: '−10', color: '#ffd166', x: 792, y: 176, ttl: 1.2 }];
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
  s.stats = win
    ? { cardsPlayed: 41, damageDealt: 184, bestChain: 5, novas: 3, gatesBroken: 3 }
    : { cardsPlayed: 23, damageDealt: 97, bestChain: 4, novas: 1, gatesBroken: 1 };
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
