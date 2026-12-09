// Deterministic option shuffling for authored MCQ banks, so the correct answer is not always in the same position.
// The same seed always gives the same order, so re-running the seed never changes a stored question.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Shuffle options of each row ([section, topic, difficulty, question, options, correctIndex, explanation]) except
 *  rows whose topic is in `keepOrder` (conventional fixed orderings such as "Only I / Only II / Both / Neither"). */
export function shuffleOptions(rows, seed, keepOrder = []) {
  const r = rng(seed);
  return rows.map((row) => {
    const [section, topic, difficulty, question, options, correct, explanation] = row;
    const order = options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (keepOrder.includes(topic)) return row;
    return [section, topic, difficulty, question, order.map((i) => options[i]), order.indexOf(correct), explanation];
  });
}
