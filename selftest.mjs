// SUITFALL selftest: rules determinism, Keeper hand, relics, nova, full-run
// termination under a greedy bot. Run: node selftest.mjs
import { CARDS, RELICS } from './game/src/config.js';
import { createRandom } from './game/src/random.js';
import { createRun } from './game/src/world.js';

let passed = 0;
const check = (name, cond) => {
  if (!cond) { console.error(`FAIL: ${name}`); process.exitCode = 1; }
  else { passed += 1; console.log(`ok: ${name}`); }
};

// 1. Determinism: same seed -> same opening hand and same scripted outcome.
function scripted(seed) {
  const run = createRun(createRandom(seed));
  run.startRun();
  const opening = run.state.hand.map((c) => c.id).join(',');
  for (let t = 0; t < 6 && run.state.screen === 'battle'; t += 1) {
    let i;
    while ((i = run.state.hand.findIndex((c) => c.cost <= run.state.energy)) >= 0) run.playCard(i);
    run.endTurn();
  }
  return { opening, score: run.state.score, hp: run.state.playerHp, keeperHp: run.state.keeper?.hp };
}
const a = scripted(7); const b = scripted(7);
check('same seed deals same opening hand', a.opening === b.opening);
check('same seed + same plays = same score/hp', JSON.stringify(a) === JSON.stringify(b));

// 2. Keeper hand: starts 4 at gate 1, plays 1 card per endTurn, reshuffles at 0.
{
  const run = createRun(createRandom(3));
  run.startRun();
  check('keeper hand starts at 4 (gate 1)', run.state.keeper.hand === 4);
  const before = run.state.keeper.hand;
  run.endTurn(); // Thorn Swipe (attack): hand runs down
  check('keeper hand shrinks after playing an attack', run.state.keeper.hand === before - 1);
  run.state.keeper.hand = 1;
  run.state.keeper.intentIndex = 0; // attack again
  run.endTurn();
  check('empty keeper hand reshuffles back to 4', run.state.keeper.hand === 4);
  run.state.keeper.intentIndex = 2; // Bark Shield: play 1, draw 1
  const h = run.state.keeper.hand;
  run.endTurn();
  check('shield play draws back up (hand unchanged)', run.state.keeper.hand === h);
}

// 3. Relics are real rules.
{
  const run = createRun(createRandom(5));
  run.startRun();
  run.state.relics = ['tideCharm', 'thornAegis'];
  run.startBattle(1);
  check('Tide Charm: +1 energy turn 1', run.state.energy === 4);
  check('Thorn Aegis: +8 block at gate start', run.state.block === 8);
  check('keeper hand is 5 at gate 2', run.state.keeper.hand === 5);
}
{
  // Star Lens nova: wake all four suits, nova deals 18 instead of 12.
  const run = createRun(createRandom(9));
  run.startRun();
  run.state.relics = ['starLens'];
  const s = run.state;
  s.keeper.hp = 200; s.keeper.maxHp = 200;
  const mk = (id) => ({ uid: Math.random(), id, ...CARDS[id] });
  s.hand = ['emberJab', 'tideCut', 'thornBite', 'starBolt'].map(mk);
  s.energy = 9;
  const hpBefore = s.keeper.hp;
  for (let i = 0; i < 4; i += 1) run.playCard(0);
  check('nova fired on 4th suit', s.novaFired && s.stats.novas === 1);
  // cards: 6 + 5 + 7 + 6(chain3 +3 => 9)... exact total only needs nova +6:
  const dealt = hpBefore - s.keeper.hp;
  check(`Star Lens nova included (dealt ${dealt} >= 12+6+card damage)`, dealt >= 18 + 6 + 5 + 7 + 6);
}

// 4. Draft offers card / mend / relic, and taking the relic applies it.
{
  const run = createRun(createRandom(13));
  run.startRun();
  const s = run.state;
  s.keeper.hp = 1;
  s.hand = [{ uid: 1, id: 'novaSigil', ...CARDS.novaSigil }];
  s.energy = 3;
  run.playCard(0);
  check('gate broken -> draft screen', s.screen === 'draft');
  check('draft offers a relic', !!s.draftRelic && !!RELICS[s.draftRelic]);
  const offered = s.draftRelic;
  check('chooseDraft(4) takes the relic', run.chooseDraft(4) === true && s.relics.includes(offered));
  check('next gate started after relic draft', s.screen === 'battle' && s.gate === 1);
}

// 5. Greedy bot: 300 seeded runs all terminate (win or loss), no crashes,
//    keeper hand always in range, wins are reachable.
{
  let wins = 0; let losses = 0; let handOk = true;
  for (let seed = 1; seed <= 300; seed += 1) {
    const run = createRun(createRandom(seed));
    run.startRun();
    let guard = 0;
    while ((run.state.screen === 'battle' || run.state.screen === 'draft') && guard++ < 400) {
      const s = run.state;
      if (s.screen === 'draft') { run.chooseDraft(seed % 3 === 0 ? 4 : seed % 3); continue; }
      if (s.keeper.hand < 0 || s.keeper.hand > 7) handOk = false;
      // play cheapest-first, preferring a new suit to chase chain/nova
      let played = true;
      while (played && s.screen === 'battle') {
        played = false;
        const idx = s.hand
          .map((c, i) => [c, i])
          .filter(([c]) => c.cost <= s.energy)
          .sort((x, y) => (s.suitsAwakened.has(x[0].suit) - s.suitsAwakened.has(y[0].suit)) || x[0].cost - y[0].cost)[0];
        if (idx) { run.playCard(idx[1]); played = true; }
      }
      if (s.screen === 'battle') run.endTurn();
    }
    if (run.state.screen === 'win') wins += 1;
    else if (run.state.screen === 'loss') losses += 1;
    else { console.error(`FAIL: seed ${seed} did not terminate (${run.state.screen})`); process.exitCode = 1; }
  }
  check(`300 greedy runs terminate (wins ${wins}, losses ${losses})`, wins + losses === 300);
  check('keeper hand stayed in 0..7 across all runs', handOk);
  check('wins are reachable by greedy play', wins > 0);
}

// 6. Reviser regressions: killing blow keeps the draft/win message (it was
// overwritten by 'Play another card'), mend + card drafts apply, and an
// empty hand / zero energy can always end the turn (no softlock).
{
  const run = createRun(createRandom(13));
  run.startRun();
  const s = run.state;
  s.keeper.hp = 1;
  s.hand = [{ uid: 1, id: 'novaSigil', ...CARDS.novaSigil }];
  s.energy = 3;
  run.playCard(0);
  check('killing blow keeps draft message', s.screen === 'draft' && /Draft a card/.test(s.message));
  check('no floaters bleed onto draft screen', s.floaters.length === 0);
  const hpBefore = s.playerHp = 20;
  check('mend draft heals +10 and starts next gate', run.chooseDraft(3) === true && s.playerHp === hpBefore + 10 && s.screen === 'battle' && s.gate === 1);
}
{
  const run = createRun(createRandom(13));
  run.startRun();
  const s = run.state;
  s.gate = 2; s.keeper.hp = 1;
  s.hand = [{ uid: 1, id: 'novaSigil', ...CARDS.novaSigil }];
  s.energy = 3;
  run.playCard(0);
  check('final killing blow keeps victory message', s.screen === 'win' && /Victory/.test(s.message));
}
{
  const run = createRun(createRandom(21));
  run.startRun();
  const s = run.state;
  s.hand = []; s.energy = 0;
  check('empty hand + 0 energy: endTurn still works (no softlock)', run.endTurn() === true && s.hand.length === 5 && s.energy === 3);
}

console.log(`\n${passed} checks passed${process.exitCode ? ' (with FAILURES)' : ''}`);
