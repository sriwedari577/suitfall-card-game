// SUITFALL boot and loop: input actions are applied to the rules in world.js,
// the renderer paints the result, and screen changes are announced for screen
// readers. ?seed=N fixes the shuffle; ?shot=poster|battle|draft|ends stages a
// deterministic frame for screenshots and sets window.__shotReady.
import { BEST_KEY } from './config.js';
import { createAudio } from './audio.js';
import { createInput, inside } from './input.js';
import { createRandom } from './random.js';
import { createRenderer, DRAFT_RECTS, END_TURN_RECT, handRects, MEND_RECT, RELIC_RECT } from './render.js';
import { stageShot } from './shots.js';
import { createRun, SCREEN_BATTLE, SCREEN_DRAFT, SCREEN_LOSS, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}

if (shot) {
  const scene = stageShot(shot, seed);
  let painted = 0;
  const paint = () => {
    if (scene.kind === 'diptych') renderer.drawDiptych(scene.win, scene.loss, 3240); // same BEST as the cover
    else renderer.draw(scene.run, { best: 3240, hover: scene.hover ?? -1 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const run = createRun(createRandom(seed));
  const input = createInput(canvas, renderer);
  const audio = createAudio();
  let best = readBest();
  let selected = 0;
  let lastScreen = run.state.screen;
  let last = performance.now();

  const announce = (msg) => { status.textContent = msg; };
  announce('Suitfall. Play a suit, wake its row, break the Keeper. Press Enter to begin.');

  function afterAction(before) {
    const s = run.state;
    if (s.screen !== before) {
      if (s.screen === SCREEN_WIN) { audio.gateBroken(); announce(`Victory! Score ${s.score}.`); }
      if (s.screen === SCREEN_LOSS) { audio.defeat(); announce(`Defeat at gate ${s.gate + 1}. Score ${s.score}.`); }
      if (s.screen === SCREEN_DRAFT) { audio.gateBroken(); announce('Gate broken. Draft a card with keys 1 to 3, mend with 4, or take the relic with 5.'); }
      if ((s.screen === SCREEN_WIN || s.screen === SCREEN_LOSS) && s.score > best) {
        best = s.score;
        try { window.localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ }
      }
    }
    announce(s.message);
  }

  function playAt(index) {
    const s = run.state;
    const card = s.hand[index];
    const before = s.screen;
    const novas = s.stats.novas;
    if (run.playCard(index)) {
      audio.cardPlayed(card.suit, s.chain);
      if (card.damage) audio.keeperHit();
      if (s.stats.novas > novas) audio.nova();
      selected = Math.min(selected, Math.max(0, s.hand.length - 1));
    }
    afterAction(before);
  }

  function handle(action) {
    const s = run.state;
    audio.unlock();
    if (action.type === 'mute') { announce(audio.toggleMute() ? 'Muted.' : 'Sound on.'); return; }
    if (s.screen === SCREEN_TITLE || s.screen === SCREEN_WIN || s.screen === SCREEN_LOSS) {
      if (action.type === 'confirm' || action.type === 'click' || action.type === 'restart') {
        run.startRun();
        selected = 0;
        announce(s.message);
      }
      return;
    }
    if (s.screen === SCREEN_DRAFT) {
      if (action.type === 'number') { const b = s.screen; run.chooseDraft(action.index); afterAction(b); }
      if (action.type === 'click') {
        const i = DRAFT_RECTS.findIndex((r) => inside(action, r));
        const b = s.screen;
        if (i >= 0) run.chooseDraft(i);
        else if (inside(action, MEND_RECT)) run.chooseDraft(3);
        else if (inside(action, RELIC_RECT)) run.chooseDraft(4);
        afterAction(b);
      }
      return;
    }
    if (s.screen === SCREEN_BATTLE) {
      if (action.type === 'number') playAt(action.index);
      else if (action.type === 'move') {
        selected = Math.max(0, Math.min(s.hand.length - 1, selected + action.delta));
      } else if (action.type === 'confirm') playAt(selected);
      else if (action.type === 'endTurn') {
        const b = s.screen; const hp = s.playerHp;
        run.endTurn();
        if (s.playerHp < hp) audio.playerHit();
        selected = 0;
        afterAction(b);
      } else if (action.type === 'click') {
        if (inside(action, END_TURN_RECT)) handle({ type: 'endTurn' });
        else {
          const i = handRects(s).findIndex((r) => inside(action, r));
          if (i >= 0) { selected = i; playAt(i); }
        }
      }
    }
  }

  function hoverIndex() {
    const s = run.state;
    const point = input.pointer();
    if (s.screen === SCREEN_BATTLE) return handRects(s).findIndex((r) => inside(point, r));
    if (s.screen === SCREEN_DRAFT) {
      const i = DRAFT_RECTS.findIndex((r) => inside(point, r));
      return i >= 0 ? i : inside(point, MEND_RECT) ? 3 : inside(point, RELIC_RECT) ? 4 : -1;
    }
    return -1;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const action of input.takeActions()) handle(action);
    run.tick(dt);
    if (run.state.screen !== lastScreen) lastScreen = run.state.screen;
    renderer.draw(run, { best, hover: hoverIndex(), selected });
  }
  requestAnimationFrame(frame);
}
