export function createHistory(initialValue = '', limit = 200) {
  return { past: [], present: initialValue, future: [], limit, lastPushAt: 0 };
}
export function pushHistory(history, nextValue, { coalesce = false } = {}) {
  if (nextValue === history.present) return history;
  const now = Date.now();
  const past = [...history.past];
  if (!(coalesce && now - history.lastPushAt < 700)) past.push(history.present);
  while (past.length > history.limit) past.shift();
  return { ...history, past, present: nextValue, future: [], lastPushAt: now };
}
export function undoHistory(history) {
  if (!history.past.length) return history;
  return { ...history, past: history.past.slice(0, -1), present: history.past.at(-1), future: [history.present, ...history.future], lastPushAt: 0 };
}
export function redoHistory(history) {
  if (!history.future.length) return history;
  return { ...history, past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1), lastPushAt: 0 };
}
