// Keyboard + mouse input, translated into plain actions for main.js.
// Click a card / press 1-8 to play it, Space or E ends the turn, arrows move
// the selection, Enter confirms, M mutes, R restarts from an end screen.
export function createInput(canvas, renderer) {
  const queue = [];
  let pointer = { x: -999, y: -999 };

  canvas.addEventListener('pointermove', (event) => {
    pointer = renderer.toStage(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer = renderer.toStage(event.clientX, event.clientY);
    queue.push({ type: 'click', x: pointer.x, y: pointer.y });
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'e') { event.preventDefault(); queue.push({ type: 'endTurn' }); }
    else if (key === 'enter') queue.push({ type: 'confirm' });
    else if (key === 'arrowleft' || key === 'a') queue.push({ type: 'move', delta: -1 });
    else if (key === 'arrowright' || key === 'd') queue.push({ type: 'move', delta: 1 });
    else if (key === 'm') queue.push({ type: 'mute' });
    else if (key === 'r') queue.push({ type: 'restart' });
    else if (/^[1-8]$/.test(key)) queue.push({ type: 'number', index: Number(key) - 1 });
  });

  return {
    takeActions() { return queue.splice(0); },
    pointer() { return pointer; },
  };
}

export const inside = (point, rect) =>
  point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
