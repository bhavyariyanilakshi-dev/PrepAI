// PrepAI coding bank, part 2: Hashing, Two Pointers, Sliding Window, Backtracking, Trees, BST, Heaps,
// Graphs, Dynamic Programming, Greedy, Bit Manipulation, Math, Matrices and Tries.
// Expected outputs come from the reference `solve`; `expect` holds hand-computed sample answers.
import { problem, rng, ints, lines, nums } from './coding.js';

const arr = (a) => `${a.length}\n${a.join(' ')}`;
const tok = (s) => s.trim().split(/\s+/);
const MOD = 1000000007;

// ---------------------------------------------------------------- tree helpers
// Trees are given in level order; the token N marks a missing child (LeetCode style: children of
// missing nodes are not listed, trailing Ns may be omitted).
const TREE_IN = 'First line: T, the number of tokens. Second line: T tokens describing the tree in level order, where N marks a missing child.';
function parseTree(t) {
  if (!t.length || t[0] === 'N') return null;
  const mk = (x) => ({ v: Number(x), l: null, r: null });
  const root = mk(t[0]); const q = [root]; let h = 0, i = 1;
  while (h < q.length && i < t.length) {
    const n = q[h++]; const a = t[i++]; if (a !== undefined && a !== 'N') { n.l = mk(a); q.push(n.l); }
    const b = t[i++]; if (b !== undefined && b !== 'N') { n.r = mk(b); q.push(n.r); }
  }
  return root;
}
const treeOf = (s, skip = 1) => { const t = tok(s); return parseTree(t.slice(skip, skip + Number(t[0]))); };
function serialize(root) {
  const out = []; const q = [root]; let h = 0;
  while (h < q.length) { const n = q[h++]; if (!n) { out.push('N'); continue; } out.push(String(n.v)); q.push(n.l, n.r); }
  while (out[out.length - 1] === 'N') out.pop();
  return out;
}
// random binary tree with n nodes; values from valFn(i)
function randomTree(r, n, valFn) {
  const root = { v: valFn(0), l: null, r: null }; const free = [[root, 'l'], [root, 'r']];
  for (let i = 1; i < n; i++) {
    const k = Math.floor(r() * free.length); const [p, side] = free[k]; free[k] = free[free.length - 1]; free.pop();
    const c = { v: valFn(i), l: null, r: null }; p[side] = c; free.push([c, 'l'], [c, 'r']);
  }
  return root;
}
const treeInput = (root, prefix = '') => { const t = serialize(root); return `${t.length}${prefix}\n${t.join(' ')}`; };
function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------------------------------------------------------------- graph helpers
const GRAPH_IN = 'First line: N (vertices, numbered 1..N) and M (edges). Next M lines: u v.';
function randomEdges(r, n, m, { dag = false } = {}) {
  const seen = new Set(); const out = []; const perm = shuffle(r, Array.from({ length: n }, (_, i) => i + 1));
  while (out.length < m) {
    let u = 1 + Math.floor(r() * n), v = 1 + Math.floor(r() * n); if (u === v) continue;
    if (dag && u > v) [u, v] = [v, u];
    const key = dag ? `${u},${v}` : `${Math.min(u, v)},${Math.max(u, v)}`; if (seen.has(key)) continue; seen.add(key);
    out.push(dag ? [perm[u - 1], perm[v - 1]] : [u, v]);
  }
  return out;
}
const readGraph = (s, weighted = false) => {
  const t = nums(s); const n = t[0], m = t[1]; const step = weighted ? 3 : 2; const e = [];
  for (let i = 0; i < m; i++) e.push(t.slice(2 + i * step, 2 + (i + 1) * step));
  return { n, m, e };
};
const adjacency = (n, e, directed = false) => { const g = Array.from({ length: n + 1 }, () => []); for (const [u, v] of e) { g[u].push(v); if (!directed) g[v].push(u); } return g; };
const graphText = (n, e) => `${n} ${e.length}${e.length ? '\n' + e.map((x) => x.join(' ')).join('\n') : ''}`;

// ================================================================ HASHING
problem({
  slug: 'majority-element', title: 'Majority Element', difficulty: 'easy', topic: 'Hashing',
  statement: 'Print the element that appears more than ⌊N/2⌋ times in the array, or -1 if no such element exists.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9 (−1 itself never appears as an array value)',
  solve: (s) => { const [n, ...a] = nums(s); const c = new Map(); for (const x of a.slice(0, n)) { c.set(x, (c.get(x) || 0) + 1); if (c.get(x) > n / 2) return String(x); } return '-1'; },
  samples: ['7\n2 2 1 1 1 2 2', '4\n1 2 3 4'], expect: ['2', '-1'],
  sampleExplanation: '2 appears 4 times out of 7, which is more than half. In [1, 2, 3, 4] every value appears once.',
  hidden: ['1\n5', '2\n3 4', '4\n7 7 8 7', (() => { const r = rng(101); const a = [...Array(2501).fill(42), ...ints(r, 2499, 0, 40)]; return arr(shuffle(r, a)); })()],
  explanation: 'Count occurrences in a hash map, or use the Boyer–Moore voting algorithm (O(1) space) followed by a verification pass.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'subarray-sum-equals-k', title: 'Subarray Sum Equals K', difficulty: 'medium', topic: 'Hashing',
  statement: 'Count the contiguous subarrays whose elements sum to exactly K.',
  input: 'First line: N and K. Second line: N integers.', output: 'A single integer (may need 64 bits).', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 1000, |K| ≤ 10^7',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1]; const seen = new Map([[0, 1]]); let p = 0, c = 0; for (const x of t.slice(2, 2 + n)) { p += x; c += seen.get(p - k) || 0; seen.set(p, (seen.get(p) || 0) + 1); } return String(c); },
  samples: ['3 2\n1 1 1', '3 3\n1 2 3'], expect: ['2', '2'],
  sampleExplanation: 'In [1,1,1] the subarrays [1,1] at positions 0–1 and 1–2 both sum to 2. In [1,2,3] both [1,2] and [3] sum to 3.',
  hidden: ['1 0\n0', '5 0\n0 0 0 0 0', '4 -1\n1 -1 -1 1', (() => { const a = ints(rng(102), 4000, -20, 20); return `4000 7\n${a.join(' ')}`; })()],
  explanation: 'Keep a hash map of how many times each prefix sum occurred. A subarray ending at i sums to K exactly when an earlier prefix equals prefix[i] − K.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'longest-consecutive-sequence', title: 'Longest Consecutive Sequence', difficulty: 'medium', topic: 'Hashing',
  statement: 'Given an unsorted array, print the length of the longest run of consecutive integers (x, x+1, x+2, …) whose values all appear in the array. Order in the array does not matter.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); const set = new Set(a.slice(0, n)); let best = 0; for (const x of set) if (!set.has(x - 1)) { let y = x; while (set.has(y + 1)) y++; best = Math.max(best, y - x + 1); } return String(best); },
  samples: ['6\n100 4 200 1 3 2', '10\n0 3 7 2 5 8 4 6 0 1'], expect: ['4', '9'],
  sampleExplanation: 'The values 1, 2, 3 and 4 form the longest run (length 4). In the second array 0 through 8 are all present (the duplicate 0 does not count twice).',
  hidden: ['1\n5', '3\n1 1 1', '5\n10 5 12 3 11', (() => { const r = rng(103); return arr(shuffle(r, [...Array.from({ length: 1500 }, (_, i) => i * 3), ...Array.from({ length: 700 }, (_, i) => 100000 + i)])); })()],
  explanation: 'Put all values in a hash set. Only start counting from x when x − 1 is absent (x starts a run), then walk x+1, x+2, … Each value is visited a constant number of times.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'group-anagrams', title: 'Count Anagram Groups', difficulty: 'medium', topic: 'Hashing',
  statement: 'Group the given lowercase words so that words in the same group are anagrams of each other. Print the number of groups.',
  input: 'First line: N. Second line: N words.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^4, 1 ≤ |word| ≤ 100',
  solve: (s) => { const [n, ...w] = tok(s); return String(new Set(w.slice(0, Number(n)).map((x) => x.split('').sort().join(''))).size); },
  samples: ['6\neat tea tan ate nat bat', '1\na'], expect: ['3', '1'],
  sampleExplanation: 'The groups are {eat, tea, ate}, {tan, nat} and {bat}.',
  hidden: ['3\nabc abc abc', '4\nab ba abc cab', (() => { const r = rng(104); const w = Array.from({ length: 3000 }, () => Array.from({ length: 3 }, () => 'abcde'[Math.floor(r() * 5)]).join('')); return `3000\n${w.join(' ')}`; })()],
  explanation: 'Use a canonical key for each word — its letters sorted, or its 26 letter counts — and count distinct keys in a hash set.', time: 'O(n · k log k)', space: 'O(n · k)',
});

// ================================================================ TWO POINTERS
problem({
  slug: 'pair-sum-sorted', title: 'Pair with Target Sum (Sorted Array)', difficulty: 'easy', topic: 'Two Pointers',
  statement: 'Given a sorted array and a target T, print YES if two elements at different positions add up to T, otherwise NO.',
  input: 'First line: N and T. Second line: N sorted integers.', output: 'YES or NO.', constraints: '2 ≤ N ≤ 10^5, |a[i]|, |T| ≤ 10^9',
  solve: (s) => { const t = nums(s); const n = t[0], T = t[1], a = t.slice(2, 2 + n); let i = 0, j = n - 1; while (i < j) { const x = a[i] + a[j]; if (x === T) return 'YES'; if (x < T) i++; else j--; } return 'NO'; },
  samples: ['5 9\n1 2 4 5 7', '4 100\n1 2 3 4'], expect: ['YES', 'NO'],
  sampleExplanation: '2 + 7 = 9. The largest possible sum in the second array is 3 + 4 = 7.',
  hidden: ['2 4\n2 2', '3 4\n2 3 5', '5 -3\n-5 -2 0 1 2', (() => { const a = Array.from({ length: 5000 }, (_, i) => i * 4); return `5000 39999\n${a.join(' ')}`; })(), (() => { const a = Array.from({ length: 5000 }, (_, i) => i * 4); return `5000 39996\n${a.join(' ')}`; })()],
  explanation: 'Start pointers at both ends: if the sum is too small move the left pointer right, if too large move the right pointer left.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'container-with-most-water', title: 'Container With Most Water', difficulty: 'medium', topic: 'Two Pointers',
  statement: 'N vertical lines stand at x = 0..N−1 with the given heights. Choose two lines that, together with the x-axis, hold the most water. Print that amount: (j − i) × min(h[i], h[j]).',
  input: 'First line: N. Second line: N heights.', output: 'A single integer (may need 64 bits).', constraints: '2 ≤ N ≤ 10^5, 0 ≤ h[i] ≤ 10^4',
  solve: (s) => { const [n, ...h] = nums(s); let i = 0, j = n - 1, best = 0; while (i < j) { best = Math.max(best, (j - i) * Math.min(h[i], h[j])); if (h[i] < h[j]) i++; else j--; } return String(best); },
  samples: ['9\n1 8 6 2 5 4 8 3 7', '2\n1 1'], expect: ['49', '1'],
  sampleExplanation: 'Lines at x = 1 (height 8) and x = 8 (height 7) are 7 apart: 7 × min(8, 7) = 49.',
  hidden: ['2\n0 5', '5\n5 5 5 5 5', '4\n1 100 100 1', (() => arr(ints(rng(105), 6000, 0, 10000)))()],
  explanation: 'Two pointers at both ends; the area is limited by the shorter line, so always move that pointer inward — moving the taller one can never help.', time: 'O(n)', space: 'O(1)',
});

// ================================================================ SLIDING WINDOW
problem({
  slug: 'max-sum-window-k', title: 'Maximum Sum of K Consecutive Elements', difficulty: 'easy', topic: 'Sliding Window',
  statement: 'Print the largest sum of any K consecutive elements of the array.',
  input: 'First line: N and K. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ K ≤ N ≤ 10^5, |a[i]| ≤ 10^4',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1], a = t.slice(2, 2 + n); let w = 0; for (let i = 0; i < k; i++) w += a[i]; let best = w; for (let i = k; i < n; i++) { w += a[i] - a[i - k]; best = Math.max(best, w); } return String(best); },
  samples: ['6 3\n2 1 5 1 3 2', '1 1\n-4'], expect: ['9', '-4'],
  sampleExplanation: 'The windows of size 3 sum to 8, 7, 9 and 6; the best is 5 + 1 + 3 = 9.',
  hidden: ['5 5\n1 2 3 4 5', '4 1\n-3 -1 -2 -4', (() => `6000 250\n${ints(rng(106), 6000, -10000, 10000).join(' ')}`)()],
  explanation: 'Compute the first window sum, then slide: add the element entering on the right and subtract the one leaving on the left.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'min-size-subarray-sum', title: 'Shortest Subarray with Sum at Least S', difficulty: 'medium', topic: 'Sliding Window',
  statement: 'Given N positive integers and a value S, print the length of the shortest contiguous subarray whose sum is at least S, or 0 if there is none.',
  input: 'First line: N and S. Second line: N positive integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, 1 ≤ a[i] ≤ 10^4, 1 ≤ S ≤ 10^9',
  solve: (s) => { const t = nums(s); const n = t[0], S = t[1], a = t.slice(2, 2 + n); let lo = 0, sum = 0, best = Infinity; for (let i = 0; i < n; i++) { sum += a[i]; while (sum >= S) { best = Math.min(best, i - lo + 1); sum -= a[lo++]; } } return String(best === Infinity ? 0 : best); },
  samples: ['6 7\n2 3 1 2 4 3', '3 100\n1 2 3'], expect: ['2', '0'],
  sampleExplanation: '[4, 3] has sum 7 with length 2, and no single element reaches 7. The whole second array only sums to 6.',
  hidden: ['1 5\n5', '5 15\n1 2 3 4 5', '5 4\n1 4 4 1 1', (() => `6000 50000\n${ints(rng(107), 6000, 1, 100).join(' ')}`)()],
  explanation: 'Grow the window to the right; while its sum is at least S, record its length and shrink it from the left. Works because all values are positive.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'longest-substring-k-distinct', title: 'Longest Substring with At Most K Distinct Characters', difficulty: 'hard', topic: 'Sliding Window',
  statement: 'Given K and a lowercase string S, print the length of the longest substring of S that contains at most K distinct characters.',
  input: 'First line: K. Second line: S.', output: 'A single integer.', constraints: '1 ≤ K ≤ 26, 1 ≤ |S| ≤ 10^5',
  solve: (s) => { const [k, w] = tok(s); const K = Number(k); const c = new Map(); let lo = 0, best = 0; for (let i = 0; i < w.length; i++) { c.set(w[i], (c.get(w[i]) || 0) + 1); while (c.size > K) { const x = w[lo++]; c.set(x, c.get(x) - 1); if (!c.get(x)) c.delete(x); } best = Math.max(best, i - lo + 1); } return String(best); },
  samples: ['2\neceba', '1\naa'], expect: ['3', '2'],
  sampleExplanation: '"ece" uses only e and c. With K = 1 the whole string "aa" qualifies.',
  hidden: ['3\na', '26\nabcxyz', '2\nabaccc', (() => { const r = rng(108); return `3\n${Array.from({ length: 8000 }, () => 'abcde'[Math.floor(r() * (r() < 0.9 ? 3 : 5))]).join('')}`; })()],
  explanation: 'Sliding window with a character → count map. Extend right; while the map holds more than K keys, shrink from the left and delete keys whose count reaches zero.', time: 'O(n)', space: 'O(K)',
});

// ================================================================ RECURSION & BACKTRACKING
problem({
  slug: 'tower-of-hanoi', title: 'Tower of Hanoi', difficulty: 'medium', topic: 'Recursion & Backtracking',
  statement: 'N disks (1 = smallest) are stacked on rod A. Move them all to rod C using rod B, moving one disk at a time and never placing a larger disk on a smaller one. Print the minimum number of moves, then every move as "disk from to", following the standard recursive solution.',
  input: 'A single integer N.', output: 'First line: the number of moves. Then one move per line, e.g. "1 A C".', constraints: '1 ≤ N ≤ 12',
  solve: (s) => { const n = Number(s.trim()); const out = []; const go = (k, from, to, via) => { if (!k) return; go(k - 1, from, via, to); out.push(`${k} ${from} ${to}`); go(k - 1, via, to, from); }; go(n, 'A', 'C', 'B'); return `${out.length}\n${out.join('\n')}`; },
  samples: ['2', '1'], expect: ['3\n1 A B\n2 A C\n1 B C', '1\n1 A C'],
  sampleExplanation: 'For 2 disks, move disk 1 out of the way to B, move disk 2 to C, then put disk 1 on top of it.',
  hidden: ['3', '5', '10'],
  explanation: 'To move k disks from X to Z: move k−1 disks from X to Y, move disk k from X to Z, then move the k−1 disks from Y to Z. The move count is 2^N − 1.', time: 'O(2^n)', space: 'O(n) recursion',
});

problem({
  slug: 'generate-parentheses', title: 'Generate Balanced Parentheses', difficulty: 'medium', topic: 'Recursion & Backtracking',
  statement: 'Print every balanced string made of N pairs of parentheses, in lexicographic order ("(" comes before ")").',
  input: 'A single integer N.', output: 'One string per line.', constraints: '1 ≤ N ≤ 10',
  solve: (s) => { const n = Number(s.trim()); const out = []; const go = (cur, open, close) => { if (cur.length === 2 * n) { out.push(cur); return; } if (open < n) go(cur + '(', open + 1, close); if (close < open) go(cur + ')', open, close + 1); }; go('', 0, 0); return out.join('\n'); },
  samples: ['2', '1'], expect: ['(())\n()()', '()'],
  sampleExplanation: 'With 2 pairs there are exactly two balanced strings, and "(())" sorts before "()()".',
  hidden: ['3', '4', '8'],
  explanation: 'Backtrack: add "(" while fewer than N are open, add ")" while it would not close more than were opened. Trying "(" first produces lexicographic order directly.', time: 'O(Catalan(n) · n)', space: 'O(n) recursion',
});

problem({
  slug: 'n-queens-count', title: 'N-Queens (Count Solutions)', difficulty: 'hard', topic: 'Recursion & Backtracking',
  statement: 'Print the number of ways to place N queens on an N × N chessboard so that no two queens attack each other.',
  input: 'A single integer N.', output: 'A single integer.', constraints: '1 ≤ N ≤ 12',
  solve: (s) => { const n = Number(s.trim()); const full = (1 << n) - 1; let c = 0; const go = (cols, d1, d2) => { if (cols === full) { c++; return; } let free = full & ~(cols | d1 | d2); while (free) { const b = free & -free; free -= b; go(cols | b, ((d1 | b) << 1) & full, (d2 | b) >> 1); } }; go(0, 0, 0); return String(c); },
  samples: ['4', '1'], expect: ['2', '1'],
  sampleExplanation: 'On a 4 × 4 board there are exactly two placements (mirror images of each other). A 1 × 1 board has one.',
  hidden: ['2', '3', '6', '8', '10'],
  explanation: 'Place one queen per row with backtracking, tracking attacked columns and both diagonals. Bitmasks make each check O(1).', time: 'O(n!) worst case', space: 'O(n)',
});

// ================================================================ TREES
problem({
  slug: 'binary-tree-height', title: 'Height of a Binary Tree', difficulty: 'easy', topic: 'Trees',
  statement: 'Print the height of the binary tree: the number of nodes on the longest path from the root down to a leaf. An empty tree has height 0.',
  input: TREE_IN, output: 'A single integer.', constraints: '0 ≤ nodes ≤ 10^4, values fit in 32-bit integers',
  solve: (s) => { const h = (n) => (n ? 1 + Math.max(h(n.l), h(n.r)) : 0); return String(h(treeOf(s))); },
  samples: ['7\n3 9 20 N N 15 7', '1\nN'], expect: ['3', '0'],
  sampleExplanation: 'The longest root-to-leaf path is 3 → 20 → 15 (or 7), which has 3 nodes. The second tree is empty.',
  hidden: ['1\n5', '5\n1 2 N 3 N', (() => treeInput(randomTree(rng(109), 2000, (i) => i)))()],
  explanation: 'height(node) = 1 + max(height(left), height(right)), with height(null) = 0. BFS level counting also works.', time: 'O(n)', space: 'O(h)',
});

problem({
  slug: 'level-order-traversal', title: 'Level Order Traversal', difficulty: 'medium', topic: 'Trees',
  statement: 'Print the values of the binary tree level by level, from left to right, with each level on its own line.',
  input: TREE_IN, output: 'One line per level.', constraints: '1 ≤ nodes ≤ 10^4 (the root is never N)',
  solve: (s) => { let lvl = [treeOf(s)]; const out = []; while (lvl.length) { out.push(lvl.map((n) => n.v).join(' ')); lvl = lvl.flatMap((n) => [n.l, n.r].filter(Boolean)); } return out.join('\n'); },
  samples: ['7\n3 9 20 N N 15 7', '3\n1 N 2'], expect: ['3\n9 20\n15 7', '1\n2'],
  sampleExplanation: 'Level 0 holds 3, level 1 holds 9 and 20, and level 2 holds 15 and 7. In the second tree 2 is the right child of 1.',
  hidden: ['1\n8', '7\n1 2 3 4 5 6 7', (() => treeInput(randomTree(rng(110), 1500, (i) => (i * 37) % 1000)))()],
  explanation: 'BFS with a queue: process the nodes of the current level (the queue size when the level starts) and enqueue their children for the next one.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'binary-tree-diameter', title: 'Diameter of a Binary Tree', difficulty: 'medium', topic: 'Trees',
  statement: 'Print the diameter of the binary tree: the number of EDGES on the longest path between any two nodes. The path need not pass through the root.',
  input: TREE_IN, output: 'A single integer.', constraints: '1 ≤ nodes ≤ 10^4 (the root is never N)',
  solve: (s) => { let best = 0; const h = (n) => { if (!n) return 0; const a = h(n.l), b = h(n.r); best = Math.max(best, a + b); return 1 + Math.max(a, b); }; h(treeOf(s)); return String(best); },
  samples: ['5\n1 2 3 4 5', '1\n1'], expect: ['3', '0'],
  sampleExplanation: 'The path 4 → 2 → 1 → 3 (or 5 → 2 → 1 → 3) has 3 edges. A single node has diameter 0.',
  hidden: ['2\n1 2', '9\n1 2 N 3 4 5 N N 6', (() => treeInput(randomTree(rng(111), 3000, (i) => i)))()],
  explanation: 'One DFS returns each subtree\'s height; at every node the longest path through it is height(left) + height(right). Keep the maximum.', time: 'O(n)', space: 'O(h)',
});

problem({
  slug: 'root-to-leaf-path-sum', title: 'Root-to-Leaf Path Sum', difficulty: 'medium', topic: 'Trees',
  statement: 'Print YES if the binary tree has a root-to-leaf path whose values add up to T, otherwise NO. A leaf is a node with no children.',
  input: 'First line: T_count (number of tokens) and T. Second line: the tokens of the tree in level order, N marking a missing child.', output: 'YES or NO.', constraints: '1 ≤ nodes ≤ 10^4, |value| ≤ 1000',
  solve: (s) => { const T = nums(s.split('\n')[0])[1]; const root = treeOf(s, 2); const go = (n, acc) => { if (!n) return false; acc += n.v; if (!n.l && !n.r) return acc === T; return go(n.l, acc) || go(n.r, acc); }; return go(root, 0) ? 'YES' : 'NO'; },
  samples: ['13 22\n5 4 8 11 N 13 4 7 2 N N N 1', '3 5\n1 2 3'], expect: ['YES', 'NO'],
  sampleExplanation: '5 → 4 → 11 → 2 adds up to 22. In the second tree the two leaf paths sum to 3 and 4.',
  hidden: ['1 7\n7', '1 0\n7', '3 1\n1 2 N', (() => { const r = rng(112); const root = randomTree(r, 1500, () => Math.floor(r() * 2001) - 1000); let n = root, sum = 0; while (n) { sum += n.v; n = n.l && n.r ? (r() < 0.5 ? n.l : n.r) : n.l || n.r; } return treeInput(root, ` ${sum}`); })(), (() => treeInput(randomTree(rng(113), 1500, (i) => (i % 7) + 1), ' 3'))()],
  explanation: 'DFS carrying the running sum; at a leaf compare it with T. A node with one child is not a leaf, so do not stop at it.', time: 'O(n)', space: 'O(h)',
});

problem({
  slug: 'lowest-common-ancestor', title: 'Lowest Common Ancestor', difficulty: 'medium', topic: 'Trees',
  statement: 'All values in the binary tree are distinct. Given two values A and B that are in the tree, print the value of their lowest common ancestor — the deepest node that has both as descendants (a node counts as its own descendant).',
  input: 'First line: T (number of tokens), A and B. Second line: the T tokens of the tree in level order, N marking a missing child.', output: 'A single integer.', constraints: '1 ≤ nodes ≤ 10^4',
  solve: (s) => { const [, A, B] = nums(s.split('\n')[0]); const root = treeOf(s, 3); const go = (n) => { if (!n || n.v === A || n.v === B) return n; const l = go(n.l), r = go(n.r); return l && r ? n : l || r; }; return String(go(root).v); },
  samples: ['11 5 1\n3 5 1 6 2 0 8 N N 7 4', '11 5 4\n3 5 1 6 2 0 8 N N 7 4'], expect: ['3', '5'],
  sampleExplanation: '5 and 1 are in different subtrees of the root 3. 4 lies inside the subtree of 5, so 5 is its own lowest common ancestor with 4.',
  hidden: ['1 9 9\n9', '3 2 3\n1 2 3', (() => { const r = rng(114); const vals = shuffle(r, Array.from({ length: 2000 }, (_, i) => i + 1)); return treeInput(randomTree(r, 2000, (i) => vals[i]), ` ${vals[1500]} ${vals[1777]}`); })()],
  explanation: 'Recursive search: return the node if it matches A or B; if both subtrees return something, the current node is the LCA, otherwise pass up whichever side found a match.', time: 'O(n)', space: 'O(h)',
});

problem({
  slug: 'binary-tree-max-path-sum', title: 'Binary Tree Maximum Path Sum', difficulty: 'hard', topic: 'Trees',
  statement: 'A path is any sequence of nodes connected by parent–child edges, using each node at most once; it need not pass through the root and must contain at least one node. Print the maximum sum of values along any path.',
  input: TREE_IN, output: 'A single integer.', constraints: '1 ≤ nodes ≤ 10^4 (the root is never N), −1000 ≤ value ≤ 1000',
  solve: (s) => { let best = -Infinity; const g = (n) => { if (!n) return 0; const a = Math.max(0, g(n.l)), b = Math.max(0, g(n.r)); best = Math.max(best, n.v + a + b); return n.v + Math.max(a, b); }; g(treeOf(s)); return String(best); },
  samples: ['3\n1 2 3', '7\n-10 9 20 N N 15 7'], expect: ['6', '42'],
  sampleExplanation: 'The path 2 → 1 → 3 sums to 6. In the second tree the best path is 15 → 20 → 7 = 42, which skips the negative root.',
  hidden: ['1\n-3', '3\n-1 -2 -3', '5\n2 -1 -2 N 5', (() => { const r = rng(115); return treeInput(randomTree(r, 2500, () => Math.floor(r() * 2001) - 1000)); })()],
  explanation: 'DFS returning the best "downward" path from each node (dropping negative child contributions). At each node update the answer with value + left gain + right gain.', time: 'O(n)', space: 'O(h)',
});

// ================================================================ BINARY SEARCH TREES
problem({
  slug: 'validate-bst', title: 'Validate a Binary Search Tree', difficulty: 'medium', topic: 'Binary Search Trees',
  statement: 'Print YES if the binary tree is a valid BST — every node is strictly greater than all values in its left subtree and strictly less than all values in its right subtree — otherwise NO.',
  input: TREE_IN, output: 'YES or NO.', constraints: '1 ≤ nodes ≤ 10^4 (the root is never N), |value| ≤ 10^9',
  solve: (s) => { const ok = (n, lo, hi) => !n || (n.v > lo && n.v < hi && ok(n.l, lo, n.v) && ok(n.r, n.v, hi)); return ok(treeOf(s), -Infinity, Infinity) ? 'YES' : 'NO'; },
  samples: ['3\n2 1 3', '7\n5 1 4 N N 3 6'], expect: ['YES', 'NO'],
  sampleExplanation: 'In the second tree 4 is the right child of 5 but is smaller than 5, so it is not a BST.',
  hidden: ['1\n0', '3\n2 2 3', '7\n5 4 6 N N 3 7',
    (() => { const r = rng(116); let root = null; for (const v of shuffle(r, Array.from({ length: 2000 }, (_, i) => i * 10))) { const node = { v, l: null, r: null }; if (!root) { root = node; continue; } let p = root; for (;;) { const side = v < p.v ? 'l' : 'r'; if (!p[side]) { p[side] = node; break; } p = p[side]; } } return treeInput(root); })(),
    (() => { const r = rng(117); let root = null; for (const v of shuffle(r, Array.from({ length: 2000 }, (_, i) => i * 10))) { const node = { v, l: null, r: null }; if (!root) { root = node; continue; } let p = root; for (;;) { const side = v < p.v ? 'l' : 'r'; if (!p[side]) { p[side] = node; break; } p = p[side]; } } let n = root; while (n.l) n = n.l; n.v = 5; let m = root.r; while (m && m.l) m = m.l; if (m) m.v = root.v - 1; return treeInput(root); })()],
  explanation: 'Pass down the allowed (low, high) range: the left child must lie in (low, node), the right child in (node, high). Checking only parent–child pairs is a common bug. An in-order traversal must also be strictly increasing.', time: 'O(n)', space: 'O(h)',
});

// ================================================================ HEAPS
problem({
  slug: 'top-k-frequent', title: 'Top K Frequent Elements', difficulty: 'medium', topic: 'Heaps',
  statement: 'Print the K most frequent values. Order them by frequency (highest first); break ties by smaller value first.',
  input: 'First line: N and K. Second line: N integers.', output: 'K integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5, 1 ≤ K ≤ number of distinct values',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1]; const f = new Map(); for (const x of t.slice(2, 2 + n)) f.set(x, (f.get(x) || 0) + 1); return [...f.keys()].sort((a, b) => f.get(b) - f.get(a) || a - b).slice(0, k).join(' '); },
  samples: ['6 2\n1 1 1 2 2 3', '1 1\n5'], expect: ['1 2', '5'],
  sampleExplanation: '1 appears three times and 2 twice, so they are the two most frequent values.',
  hidden: ['4 2\n4 3 2 1', '5 1\n-1 -1 2 2 3', (() => `5000 10\n${ints(rng(118), 5000, 1, 200).join(' ')}`)()],
  explanation: 'Count frequencies with a hash map, then keep a size-K min-heap ordered by (frequency, −value), or bucket the values by frequency.', time: 'O(n log k)', space: 'O(n)',
});

problem({
  slug: 'merge-k-sorted-arrays', title: 'Merge K Sorted Arrays', difficulty: 'medium', topic: 'Heaps',
  statement: 'Merge K sorted arrays into one sorted array and print it.',
  input: 'First line: K. Next K lines: the length n of an array followed by its n sorted values (n may be 0).', output: 'All values in sorted order, space-separated.', constraints: '1 ≤ K ≤ 10^4, total values between 1 and 10^5',
  solve: (s) => { const t = nums(s); const k = t[0]; let i = 1; const all = []; for (let j = 0; j < k; j++) { const n = t[i++]; all.push(...t.slice(i, i + n)); i += n; } return all.sort((a, b) => a - b).join(' '); },
  samples: ['3\n3 1 4 7\n2 2 5\n3 3 6 9', '2\n1 5\n1 5'], expect: ['1 2 3 4 5 6 7 9', '5 5'],
  sampleExplanation: 'Taking the smallest front element each time gives 1, 2, 3, 4, 5, 6, 7, 9. Duplicates from different arrays are all kept.',
  hidden: ['1\n1 -4', '3\n0\n2 1 2\n0', (() => { const r = rng(119); const rows = Array.from({ length: 50 }, () => { const a = ints(r, Math.floor(r() * 120), -1e6, 1e6).sort((x, y) => x - y); return `${a.length}${a.length ? ' ' + a.join(' ') : ''}`; }); return `50\n${rows.join('\n')}`; })()],
  explanation: 'Push the first element of every array into a min-heap of (value, array, index); pop the smallest, output it and push the next element from the same array.', time: 'O(N log K)', space: 'O(K)',
});

problem({
  slug: 'running-median', title: 'Running Median', difficulty: 'hard', topic: 'Heaps',
  statement: 'Numbers arrive one at a time. After each arrival print the median of all numbers so far. When the count is even, print the LOWER of the two middle values.',
  input: 'First line: N. Second line: N integers in arrival order.', output: 'N integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); const sorted = []; const out = []; for (const x of a.slice(0, n)) { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; } sorted.splice(lo, 0, x); out.push(sorted[(sorted.length - 1) >> 1]); } return out.join(' '); },
  samples: ['5\n5 15 1 3 8', '1\n-2'], expect: ['5 5 5 3 5', '-2'],
  sampleExplanation: 'After 5, 15 the middle values are 5 and 15, and the lower one is 5. After 5, 15, 1, 3 the sorted list is 1, 3, 5, 15, so the lower median is 3.',
  hidden: ['4\n1 2 3 4', '4\n4 3 2 1', '5\n7 7 7 7 7', (() => arr(ints(rng(120), 3000, -1e9, 1e9)))()],
  explanation: 'Keep a max-heap for the lower half and a min-heap for the upper half, rebalancing so the lower half has the same size or one more element; its top is the (lower) median.', time: 'O(n log n)', space: 'O(n)',
});

// ================================================================ GRAPHS
problem({
  slug: 'shortest-path-unweighted', title: 'Shortest Path in an Unweighted Graph', difficulty: 'medium', topic: 'Graphs',
  statement: 'Given an undirected, unweighted graph, print the minimum number of edges on a path from vertex 1 to vertex N, or -1 if N is unreachable.',
  input: GRAPH_IN, output: 'A single integer.', constraints: '2 ≤ N ≤ 10^5, 0 ≤ M ≤ 2·10^5',
  solve: (s) => { const { n, e } = readGraph(s); const g = adjacency(n, e); const d = Array(n + 1).fill(-1); d[1] = 0; const q = [1]; for (let h = 0; h < q.length; h++) for (const v of g[q[h]]) if (d[v] < 0) { d[v] = d[q[h]] + 1; q.push(v); } return String(d[n]); },
  samples: ['4 4\n1 2\n2 3\n3 4\n1 3', '3 1\n1 2'], expect: ['2', '-1'],
  sampleExplanation: '1 → 3 → 4 uses 2 edges. In the second graph vertex 3 has no edges.',
  hidden: ['2 1\n1 2', '5 4\n1 2\n2 3\n3 4\n4 5', (() => graphText(3000, randomEdges(rng(121), 3000, 4500)))(), (() => graphText(3000, randomEdges(rng(122), 3000, 1200)))()],
  explanation: 'Breadth-first search from vertex 1: the first time a vertex is reached is along a shortest path.', time: 'O(N + M)', space: 'O(N + M)',
});

problem({
  slug: 'dijkstra-shortest-paths', title: 'Shortest Paths with Weights (Dijkstra)', difficulty: 'hard', topic: 'Graphs',
  statement: 'Given a directed graph with positive edge weights, print the shortest distance from vertex 1 to every vertex 1..N, using -1 for unreachable vertices.',
  input: 'First line: N and M. Next M lines: u v w — an edge from u to v of weight w.', output: 'N integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ M ≤ 2·10^5, 1 ≤ w ≤ 10^4',
  solve: (s) => { const { n, e } = readGraph(s, true); const g = Array.from({ length: n + 1 }, () => []); for (const [u, v, w] of e) g[u].push([v, w]); const d = Array(n + 1).fill(Infinity); const done = Array(n + 1).fill(false); d[1] = 0; for (;;) { let u = -1; for (let i = 1; i <= n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i; if (u < 0) break; done[u] = true; for (const [v, w] of g[u]) if (d[u] + w < d[v]) d[v] = d[u] + w; } return d.slice(1).map((x) => (x === Infinity ? -1 : x)).join(' '); },
  samples: ['4 4\n1 2 4\n1 3 1\n3 2 2\n2 4 5', '2 0'], expect: ['0 3 1 8', '0 -1'],
  sampleExplanation: 'Going 1 → 3 → 2 costs 1 + 2 = 3, which is cheaper than the direct edge of 4. Vertex 4 is then reached at 3 + 5 = 8.',
  hidden: ['1 0', '3 3\n1 2 10\n1 3 1\n3 2 1', (() => { const r = rng(123); const e = randomEdges(r, 1500, 6000).map(([u, v]) => (r() < 0.5 ? [u, v] : [v, u])).map(([u, v]) => [u, v, 1 + Math.floor(r() * 10000)]); return graphText(1500, e); })()],
  explanation: 'Dijkstra with a min-priority queue: repeatedly settle the unvisited vertex with the smallest tentative distance and relax its outgoing edges. Positive weights guarantee a settled distance is final.', time: 'O((N + M) log N)', space: 'O(N + M)',
});

problem({
  slug: 'topological-sort', title: 'Topological Sort (Lexicographically Smallest)', difficulty: 'hard', topic: 'Graphs',
  statement: 'Order the vertices of a directed graph so that every edge u → v has u before v. Among all valid orders, print the lexicographically smallest one. If the graph has a cycle, print IMPOSSIBLE.',
  input: GRAPH_IN + ' Each edge is directed from u to v.', output: 'N integers separated by spaces, or IMPOSSIBLE.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ M ≤ 2·10^5',
  solve: (s) => { const { n, e } = readGraph(s); const g = adjacency(n, e, true); const indeg = Array(n + 1).fill(0); for (const [, v] of e) indeg[v]++; const ready = new Set(); for (let i = 1; i <= n; i++) if (!indeg[i]) ready.add(i); const out = []; while (ready.size) { let u = Infinity; for (const x of ready) if (x < u) u = x; ready.delete(u); out.push(u); for (const v of g[u]) if (--indeg[v] === 0) ready.add(v); } return out.length === n ? out.join(' ') : 'IMPOSSIBLE'; },
  samples: ['4 3\n1 2\n1 3\n3 2', '2 2\n1 2\n2 1'], expect: ['1 3 2 4', 'IMPOSSIBLE'],
  sampleExplanation: 'At the start 1 and 4 have no incoming edges and 1 is smaller, so it goes first. After 1, vertex 3 is free (2 still waits for 3). Choosing the smallest free vertex each time gives 1 3 2 4. The second graph is a cycle.',
  hidden: ['1 0', '3 0', '3 3\n1 2\n2 3\n3 1', (() => graphText(1500, randomEdges(rng(124), 1500, 4000, { dag: true })))(), (() => { const e = randomEdges(rng(125), 1200, 3000, { dag: true }); e.push([e[0][1], e[0][0]]); return graphText(1200, e); })()],
  explanation: "Kahn's algorithm with a min-heap instead of a queue: always output the smallest vertex whose in-degree is zero. If fewer than N vertices are output, there is a cycle.", time: 'O((N + M) log N)', space: 'O(N + M)',
});

problem({
  slug: 'connected-components', title: 'Count Connected Components', difficulty: 'easy', topic: 'Graphs',
  statement: 'Print the number of connected components in an undirected graph. An isolated vertex is a component on its own.',
  input: GRAPH_IN, output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ M ≤ 2·10^5',
  solve: (s) => { const { n, e } = readGraph(s); const p = Array.from({ length: n + 1 }, (_, i) => i); const f = (x) => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; }; let c = n; for (const [u, v] of e) { const a = f(u), b = f(v); if (a !== b) { p[a] = b; c--; } } return String(c); },
  samples: ['5 3\n1 2\n2 3\n4 5', '3 0'], expect: ['2', '3'],
  sampleExplanation: 'The components are {1, 2, 3} and {4, 5}. With no edges each of the 3 vertices is its own component.',
  hidden: ['1 0', '4 6\n1 2\n1 3\n1 4\n2 3\n2 4\n3 4', (() => graphText(4000, randomEdges(rng(126), 4000, 2500)))()],
  explanation: 'Run DFS/BFS from every unvisited vertex and count the starts, or merge edge endpoints with a disjoint-set union and count the roots.', time: 'O(N + M)', space: 'O(N)',
});

problem({
  slug: 'cycle-in-undirected-graph', title: 'Detect a Cycle in an Undirected Graph', difficulty: 'medium', topic: 'Graphs',
  statement: 'Print YES if the undirected graph contains a cycle, otherwise NO. There are no self-loops or repeated edges.',
  input: GRAPH_IN, output: 'YES or NO.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ M ≤ 2·10^5',
  solve: (s) => { const { n, e } = readGraph(s); const p = Array.from({ length: n + 1 }, (_, i) => i); const f = (x) => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; }; for (const [u, v] of e) { const a = f(u), b = f(v); if (a === b) return 'YES'; p[a] = b; } return 'NO'; },
  samples: ['3 3\n1 2\n2 3\n3 1', '4 3\n1 2\n2 3\n3 4'], expect: ['YES', 'NO'],
  sampleExplanation: '1–2–3–1 is a triangle. The second graph is a simple path, which is a tree and so has no cycle.',
  hidden: ['1 0', '5 4\n1 2\n1 3\n1 4\n1 5', (() => { const r = rng(127); const e = []; for (let v = 2; v <= 3000; v++) e.push([1 + Math.floor(r() * (v - 1)), v]); return graphText(3000, shuffle(r, e)); })(), (() => graphText(3000, randomEdges(rng(128), 3000, 3000)))()],
  explanation: 'Union-find: an edge whose endpoints already share a root closes a cycle. Alternatively, DFS and look for a visited neighbour that is not the parent.', time: 'O(M α(N))', space: 'O(N)',
});

problem({
  slug: 'bipartite-check', title: 'Is the Graph Bipartite?', difficulty: 'medium', topic: 'Graphs',
  statement: 'Print YES if the vertices of the undirected graph can be coloured with two colours so that every edge joins different colours, otherwise NO. The graph may be disconnected.',
  input: GRAPH_IN, output: 'YES or NO.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ M ≤ 2·10^5',
  solve: (s) => { const { n, e } = readGraph(s); const g = adjacency(n, e); const c = Array(n + 1).fill(-1); for (let st = 1; st <= n; st++) { if (c[st] >= 0) continue; c[st] = 0; const q = [st]; for (let h = 0; h < q.length; h++) for (const v of g[q[h]]) { if (c[v] < 0) { c[v] = 1 - c[q[h]]; q.push(v); } else if (c[v] === c[q[h]]) return 'NO'; } } return 'YES'; },
  samples: ['4 4\n1 2\n2 3\n3 4\n4 1', '3 3\n1 2\n2 3\n3 1'], expect: ['YES', 'NO'],
  sampleExplanation: 'The 4-cycle alternates colours: {1, 3} and {2, 4}. A triangle (odd cycle) cannot be 2-coloured.',
  hidden: ['1 0', '6 3\n1 2\n3 4\n5 6', (() => { const r = rng(129); const e = randomEdges(r, 2000, 3000).filter(([u, v]) => (u + v) % 2 === 1); return graphText(2000, e); })(), (() => graphText(2000, randomEdges(rng(130), 2000, 2500)))()],
  explanation: 'BFS colouring from every uncoloured vertex: give neighbours the opposite colour; an edge between two vertices of the same colour means an odd cycle.', time: 'O(N + M)', space: 'O(N + M)',
});

// ================================================================ DYNAMIC PROGRAMMING
problem({
  slug: 'climbing-stairs', title: 'Climbing Stairs', difficulty: 'easy', topic: 'Dynamic Programming',
  statement: 'You climb a staircase of N steps, taking 1 or 2 steps at a time. Print the number of distinct ways to reach the top, modulo 1,000,000,007.',
  input: 'A single integer N.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^6',
  solve: (s) => { const n = Number(s.trim()); let a = 1, b = 1; for (let i = 2; i <= n; i++) [a, b] = [b, (a + b) % MOD]; return String(b); },
  samples: ['2', '3'], expect: ['2', '3'],
  sampleExplanation: 'For 2 steps: 1+1 or 2. For 3 steps: 1+1+1, 1+2 or 2+1.',
  hidden: ['1', '10', '45', '1000000'],
  explanation: 'ways(n) = ways(n−1) + ways(n−2): the last move was either 1 step or 2 steps. Keep only the last two values.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'coin-change-min', title: 'Coin Change (Fewest Coins)', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'Given coin denominations (unlimited supply of each) and an amount A, print the fewest coins needed to make exactly A, or -1 if it cannot be made.',
  input: 'First line: N (number of denominations) and A. Second line: N denominations.', output: 'A single integer.', constraints: '1 ≤ N ≤ 100, 1 ≤ coin ≤ 10^4, 0 ≤ A ≤ 10^4',
  solve: (s) => { const t = nums(s); const n = t[0], A = t[1], c = t.slice(2, 2 + n); const dp = Array(A + 1).fill(Infinity); dp[0] = 0; for (let x = 1; x <= A; x++) for (const k of c) if (k <= x && dp[x - k] + 1 < dp[x]) dp[x] = dp[x - k] + 1; return String(dp[A] === Infinity ? -1 : dp[A]); },
  samples: ['3 11\n1 2 5', '1 3\n2'], expect: ['3', '-1'],
  sampleExplanation: '11 = 5 + 5 + 1 uses 3 coins. Only even amounts can be made from 2s.',
  hidden: ['1 0\n7', '3 6\n1 3 4', '2 7\n2 4', '4 9999\n7 13 101 503', (() => `20 10000\n${ints(rng(131), 20, 5, 500).join(' ')}`)()],
  explanation: 'dp[x] = 1 + min(dp[x − coin]) over all coins ≤ x, with dp[0] = 0. Greedy (largest coin first) fails, e.g. coins {1,3,4} and amount 6.', time: 'O(A · N)', space: 'O(A)',
});

problem({
  slug: 'longest-common-subsequence', title: 'Longest Common Subsequence', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'Print the length of the longest common subsequence of strings A and B. A subsequence keeps the order of characters but need not be contiguous.',
  input: 'First line: A. Second line: B.', output: 'A single integer.', constraints: '1 ≤ |A|, |B| ≤ 3000, lowercase letters',
  solve: (s) => { const [a, b] = tok(s); const m = b.length; let prev = new Array(m + 1).fill(0); for (const ch of a) { const cur = new Array(m + 1).fill(0); for (let j = 1; j <= m; j++) cur[j] = ch === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; } return String(prev[m]); },
  samples: ['abcde\nace', 'abc\ndef'], expect: ['3', '0'],
  sampleExplanation: '"ace" appears in order in both strings. "abc" and "def" share no characters.',
  hidden: ['a\na', 'abc\nabc', 'abcbdab\nbdcaba', (() => { const r = rng(132); const g = (n) => Array.from({ length: n }, () => 'abcd'[Math.floor(r() * 4)]).join(''); return `${g(1500)}\n${g(1400)}`; })()],
  explanation: 'dp[i][j] = dp[i−1][j−1] + 1 if A[i] = B[j], else max(dp[i−1][j], dp[i][j−1]). Only two rows are needed.', time: 'O(|A|·|B|)', space: 'O(|B|)',
});

problem({
  slug: 'knapsack-01', title: '0/1 Knapsack', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'There are N items with weights w[i] and values v[i], and a bag of capacity W. Each item can be taken at most once. Print the maximum total value that fits in the bag.',
  input: 'First line: N and W. Second line: N weights. Third line: N values.', output: 'A single integer.', constraints: '1 ≤ N ≤ 1000, 1 ≤ W ≤ 10^4, 1 ≤ w[i] ≤ 10^4, 0 ≤ v[i] ≤ 10^6',
  solve: (s) => { const t = nums(s); const n = t[0], W = t[1], w = t.slice(2, 2 + n), v = t.slice(2 + n, 2 + 2 * n); const dp = new Array(W + 1).fill(0); for (let i = 0; i < n; i++) for (let c = W; c >= w[i]; c--) dp[c] = Math.max(dp[c], dp[c - w[i]] + v[i]); return String(dp[W]); },
  samples: ['3 4\n4 5 1\n1 2 3', '3 50\n10 20 30\n60 100 120'], expect: ['3', '220'],
  sampleExplanation: 'In the first case the weight-5 item never fits, and the weight-1 and weight-4 items together exceed 4, so the best is value 3. In the second, items 2 and 3 (weight 50) give 220.',
  hidden: ['1 1\n2\n5', '4 10\n5 4 6 3\n10 40 30 50', (() => { const r = rng(133); return `200 5000\n${ints(r, 200, 1, 400).join(' ')}\n${ints(r, 200, 0, 1000000).join(' ')}`; })()],
  explanation: 'dp[c] = best value with capacity c. For each item iterate c downward (so the item is used at most once): dp[c] = max(dp[c], dp[c − w] + v).', time: 'O(N · W)', space: 'O(W)',
});

problem({
  slug: 'longest-increasing-subsequence', title: 'Longest Increasing Subsequence', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'Print the length of the longest strictly increasing subsequence of the array.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); const tails = []; for (const x of a.slice(0, n)) { let lo = 0, hi = tails.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tails[m] < x) lo = m + 1; else hi = m; } tails[lo] = x; } return String(tails.length); },
  samples: ['8\n10 9 2 5 3 7 101 18', '6\n0 1 0 3 2 3'], expect: ['4', '4'],
  sampleExplanation: '2, 3, 7, 18 (or 2, 5, 7, 101) has length 4. In the second array 0, 1, 2, 3 has length 4.',
  hidden: ['1\n5', '5\n7 7 7 7 7', '5\n5 4 3 2 1', (() => arr(ints(rng(134), 6000, -1e9, 1e9)))()],
  explanation: 'O(n²) DP works for small N. For 10^5 keep tails[k] = smallest possible tail of an increasing subsequence of length k+1 and binary-search where each element goes.', time: 'O(n log n)', space: 'O(n)',
});

problem({
  slug: 'edit-distance', title: 'Edit Distance', difficulty: 'hard', topic: 'Dynamic Programming',
  statement: 'Print the minimum number of single-character insertions, deletions and replacements needed to turn string A into string B.',
  input: 'First line: A. Second line: B.', output: 'A single integer.', constraints: '1 ≤ |A|, |B| ≤ 2000, lowercase letters',
  solve: (s) => { const [a, b] = tok(s); const m = b.length; let prev = Array.from({ length: m + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= m; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]); prev = cur; } return String(prev[m]); },
  samples: ['horse\nros', 'intention\nexecution'], expect: ['3', '5'],
  sampleExplanation: 'horse → rorse (replace h) → rose (delete r) → ros (delete e) takes 3 operations.',
  hidden: ['a\na', 'a\nb', 'abc\nabcdef', 'kitten\nsitting', (() => { const r = rng(135); const g = (n) => Array.from({ length: n }, () => 'abc'[Math.floor(r() * 3)]).join(''); return `${g(900)}\n${g(1000)}`; })()],
  explanation: 'dp[i][j] = dp[i−1][j−1] if the characters match, else 1 + min(replace dp[i−1][j−1], delete dp[i−1][j], insert dp[i][j−1]). Base cases: dp[i][0] = i, dp[0][j] = j.', time: 'O(|A|·|B|)', space: 'O(|B|)',
});

problem({
  slug: 'unique-paths-with-obstacles', title: 'Grid Paths with Obstacles', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'In an R × C grid, 0 is a free cell and 1 is an obstacle. Moving only right or down, count the paths from the top-left to the bottom-right cell, modulo 1,000,000,007. If either corner is blocked, the answer is 0.',
  input: 'First line: R and C. Next R lines: C digits without spaces.', output: 'A single integer.', constraints: '1 ≤ R, C ≤ 1000',
  solve: (s) => { const L = lines(s).filter((l) => l.trim()); const [R, C] = nums(L[0]); const g = L.slice(1, 1 + R).map((x) => x.trim()); const dp = new Array(C).fill(0); dp[0] = g[0][0] === '0' ? 1 : 0; for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { if (g[i][j] === '1') dp[j] = 0; else if (j > 0) dp[j] = (dp[j] + dp[j - 1]) % MOD; } return String(dp[C - 1]); },
  samples: ['3 3\n000\n010\n000', '2 2\n01\n00'], expect: ['2', '1'],
  sampleExplanation: 'The centre obstacle leaves two routes: along the top row and down the right side, or down the left side and along the bottom. In the second grid the only route is down, then right.',
  hidden: ['1 1\n0', '1 1\n1', '2 2\n00\n01', '3 4\n0000\n0000\n0000', (() => { const r = rng(136); const rows = Array.from({ length: 300 }, () => Array.from({ length: 300 }, () => (r() < 0.08 ? '1' : '0')).join('')); rows[0] = '0' + rows[0].slice(1); rows[299] = rows[299].slice(0, 299) + '0'; return `300 300\n${rows.join('\n')}`; })()],
  explanation: 'paths[i][j] = paths[i−1][j] + paths[i][j−1] for free cells and 0 for obstacles. A single row array updated left to right is enough.', time: 'O(R·C)', space: 'O(C)',
});

problem({
  slug: 'matrix-chain-multiplication', title: 'Matrix Chain Multiplication', difficulty: 'hard', topic: 'Dynamic Programming',
  statement: 'Matrix i has dimensions p[i−1] × p[i] for i = 1..N−1. Multiplying an a × b matrix by a b × c matrix costs a·b·c scalar multiplications. Print the minimum total cost to multiply the whole chain.',
  input: 'First line: N (the number of dimensions). Second line: p[0] … p[N−1].', output: 'A single integer (may need 64 bits).', constraints: '2 ≤ N ≤ 200, 1 ≤ p[i] ≤ 100',
  solve: (s) => { const [n, ...p] = nums(s); const m = n - 1; const dp = Array.from({ length: m }, () => new Array(m).fill(0)); for (let len = 2; len <= m; len++) for (let i = 0; i + len - 1 < m; i++) { const j = i + len - 1; let best = Infinity; for (let k = i; k < j; k++) best = Math.min(best, dp[i][k] + dp[k + 1][j] + p[i] * p[k + 1] * p[j + 1]); dp[i][j] = best; } return String(m ? dp[0][m - 1] : 0); },
  samples: ['4\n10 20 30 40', '3\n10 20 30'], expect: ['18000', '6000'],
  sampleExplanation: 'For 10×20, 20×30 and 30×40 matrices, (AB)C costs 10·20·30 + 10·30·40 = 18000, while A(BC) costs 32000. A single product costs 10·20·30 = 6000.',
  hidden: ['2\n5 7', '5\n40 20 30 10 30', '6\n1 2 3 4 3 1', (() => arr(ints(rng(137), 120, 1, 100)))()],
  explanation: 'Interval DP: cost[i][j] = min over split k of cost[i][k] + cost[k+1][j] + p[i]·p[k+1]·p[j+1], filling intervals in increasing length.', time: 'O(n³)', space: 'O(n²)',
});

problem({
  slug: 'word-break', title: 'Word Break', difficulty: 'hard', topic: 'Dynamic Programming',
  statement: 'Print YES if string S can be split into a sequence of one or more dictionary words (words may be reused), otherwise NO.',
  input: 'First line: N, the dictionary size. Second line: N words. Third line: S.', output: 'YES or NO.', constraints: '1 ≤ N ≤ 1000, 1 ≤ |word| ≤ 20, 1 ≤ |S| ≤ 10^4, lowercase letters',
  solve: (s) => { const L = lines(s).map((x) => x.trim()); const dict = new Set(L[1].split(/\s+/)); const w = L[2]; const ok = new Array(w.length + 1).fill(false); ok[0] = true; for (let i = 1; i <= w.length; i++) for (let k = Math.max(0, i - 20); k < i && !ok[i]; k++) if (ok[k] && dict.has(w.slice(k, i))) ok[i] = true; return ok[w.length] ? 'YES' : 'NO'; },
  samples: ['2\nleet code\nleetcode', '5\ncats dog sand and cat\ncatsandog'], expect: ['YES', 'NO'],
  sampleExplanation: '"leetcode" = "leet" + "code". "catsandog" can start with "cats"+"and" or "cat"+"sand", but the leftover "og" is never a word.',
  hidden: ['1\na\naaaa', '2\napple pen\napplepenapple', '3\na aa aaa\n' + 'a'.repeat(3000) + 'b', '4\nab abc cd d\n' + 'abcd'.repeat(500)],
  explanation: 'ok[i] is true when some ok[k] is true and S[k..i) is a dictionary word. Plain recursion without memoisation is exponential on inputs like "aaa…ab".', time: 'O(|S| · maxLen)', space: 'O(|S|)',
});

// ================================================================ GREEDY
problem({
  slug: 'activity-selection', title: 'Activity Selection', difficulty: 'easy', topic: 'Greedy',
  statement: 'Given N activities with start and end times, print the maximum number of activities one person can do. An activity may start exactly when the previous one ends.',
  input: 'First line: N. Next N lines: start end.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ start < end ≤ 10^9',
  solve: (s) => { const t = nums(s); const n = t[0]; const a = []; for (let i = 0; i < n; i++) a.push([t[1 + 2 * i], t[2 + 2 * i]]); a.sort((x, y) => x[1] - y[1] || x[0] - y[0]); let last = -Infinity, c = 0; for (const [st, en] of a) if (st >= last) { c++; last = en; } return String(c); },
  samples: ['6\n1 2\n3 4\n0 6\n5 7\n8 9\n5 9', '1\n0 5'], expect: ['4', '1'],
  sampleExplanation: 'Choosing by earliest finish gives (1,2), (3,4), (5,7) and (8,9).',
  hidden: ['3\n1 3\n3 5\n5 7', '3\n1 10\n2 3\n4 5', (() => { const r = rng(138); const rows = Array.from({ length: 4000 }, () => { const a = Math.floor(r() * 100000); return `${a} ${a + 1 + Math.floor(r() * 200)}`; }); return `4000\n${rows.join('\n')}`; })()],
  explanation: 'Sort by end time and repeatedly take the first activity that starts no earlier than the last chosen one ends. Finishing early always leaves the most room.', time: 'O(n log n)', space: 'O(n)',
});

problem({
  slug: 'jump-game-min-jumps', title: 'Minimum Jumps to Reach the End', difficulty: 'hard', topic: 'Greedy',
  statement: 'You start at index 0. a[i] is the maximum jump length from index i. Print the minimum number of jumps to reach index N−1, or -1 if it is unreachable.',
  input: 'First line: N. Second line: N non-negative integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ a[i] ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); if (n === 1) return '0'; let jumps = 0, end = 0, far = 0; for (let i = 0; i < n - 1; i++) { far = Math.max(far, i + a[i]); if (i === end) { if (far <= i) return '-1'; jumps++; end = far; if (end >= n - 1) break; } } return String(jumps); },
  samples: ['5\n2 3 1 1 4', '5\n3 2 1 0 4'], expect: ['2', '-1'],
  sampleExplanation: 'Jump from 0 to 1, then from 1 (length 3) straight to the end. In the second array every route lands on index 3, whose value 0 traps you.',
  hidden: ['1\n0', '2\n0 1', '6\n1 1 1 1 1 1', '3\n5 0 0', (() => { const r = rng(139); const a = ints(r, 6000, 1, 6); return arr(a); })()],
  explanation: 'Greedy BFS over ranges: the current jump covers indices up to `end`; while scanning that range track the farthest reachable index, which becomes the next range when you pass `end`.', time: 'O(n)', space: 'O(1)',
});

// ================================================================ BIT MANIPULATION
problem({
  slug: 'count-set-bits', title: 'Count Set Bits', difficulty: 'easy', topic: 'Bit Manipulation',
  statement: 'Print the number of 1 bits in the binary representation of the non-negative integer N.',
  input: 'A single integer N.', output: 'A single integer.', constraints: '0 ≤ N ≤ 10^18',
  solve: (s) => String(BigInt(s.trim()).toString(2).split('').filter((c) => c === '1').length),
  samples: ['11', '0'], expect: ['3', '0'],
  sampleExplanation: '11 in binary is 1011, which has three 1 bits.',
  hidden: ['1', '1024', '2147483647', '1000000000000000000'],
  explanation: 'Repeatedly clear the lowest set bit with n &= n − 1 and count iterations (Kernighan\'s trick), or use a built-in popcount on a 64-bit integer.', time: 'O(number of set bits)', space: 'O(1)',
});

problem({
  slug: 'single-number', title: 'Find the Single Number', difficulty: 'easy', topic: 'Bit Manipulation',
  statement: 'Every value in the array appears exactly twice except one, which appears once. Print that value using O(1) extra space.',
  input: 'First line: N (odd). Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N < 10^5, |a[i]| ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); const c = new Map(); for (const x of a.slice(0, n)) c.set(x, (c.get(x) || 0) + 1); for (const [k, v] of c) if (v === 1) return String(k); return ''; },
  samples: ['5\n4 1 2 1 2', '1\n1'], expect: ['4', '1'],
  sampleExplanation: '1 and 2 each appear twice, leaving 4.',
  hidden: ['3\n-7 3 3', '7\n9 8 7 9 8 7 0', (() => { const r = rng(140); const v = ints(r, 2500, -1e9, 1e9); const u = [...new Set(v)]; const single = u.pop(); return arr(shuffle(r, [...u, ...u, single])); })()],
  explanation: 'XOR all values: x ^ x = 0 and x ^ 0 = x, so the pairs cancel and the single value remains.', time: 'O(n)', space: 'O(1)',
});

// ================================================================ MATH
problem({
  slug: 'gcd-and-lcm', title: 'GCD and LCM', difficulty: 'easy', topic: 'Math',
  statement: 'Print the greatest common divisor and the least common multiple of two positive integers A and B.',
  input: 'A single line: A and B.', output: 'Two integers: GCD and LCM.', constraints: '1 ≤ A, B ≤ 10^9 (the LCM may need 64 bits)',
  solve: (s) => { const [a, b] = tok(s).map(BigInt); const g = (x, y) => (y ? g(y, x % y) : x); const d = g(a, b); return `${d} ${(a / d) * b}`; },
  samples: ['12 18', '7 13'], expect: ['6 36', '1 91'],
  sampleExplanation: '12 = 2²·3 and 18 = 2·3², so the GCD is 6 and the LCM is 36. 7 and 13 are coprime, so the LCM is their product.',
  hidden: ['1 1', '1000000000 999999999', '48 180', '1000000000 1000000000'],
  explanation: 'Euclid: gcd(a, b) = gcd(b, a mod b). Then lcm = a / gcd · b (divide first to avoid overflow).', time: 'O(log min(A, B))', space: 'O(1)',
});

problem({
  slug: 'count-primes', title: 'Count Primes up to N', difficulty: 'medium', topic: 'Math',
  statement: 'Print how many prime numbers are less than or equal to N.',
  input: 'A single integer N.', output: 'A single integer.', constraints: '0 ≤ N ≤ 10^7',
  solve: (s) => { const n = Number(s.trim()); if (n < 2) return '0'; const comp = new Uint8Array(n + 1); let c = 0; for (let i = 2; i <= n; i++) { if (comp[i]) continue; c++; for (let j = i * i; j <= n; j += i) comp[j] = 1; } return String(c); },
  samples: ['10', '1'], expect: ['4', '0'],
  sampleExplanation: 'The primes up to 10 are 2, 3, 5 and 7. 1 is not prime.',
  hidden: ['2', '100', '999983', '10000000'],
  explanation: 'Sieve of Eratosthenes: for each prime p, mark multiples from p² as composite. Trial division per number is far too slow for 10^7.', time: 'O(N log log N)', space: 'O(N)',
});

problem({
  slug: 'modular-exponentiation', title: 'Modular Exponentiation', difficulty: 'medium', topic: 'Math',
  statement: 'Print A^B mod M.',
  input: 'A single line: A, B and M.', output: 'A single integer.', constraints: '0 ≤ A ≤ 10^9, 0 ≤ B ≤ 10^18, 1 ≤ M ≤ 10^9',
  solve: (s) => { let [a, b, m] = tok(s).map(BigInt); let r = 1n % m; a %= m; while (b > 0n) { if (b & 1n) r = (r * a) % m; a = (a * a) % m; b >>= 1n; } return String(r); },
  samples: ['2 10 1000', '3 0 7'], expect: ['24', '1'],
  sampleExplanation: '2^10 = 1024 and 1024 mod 1000 = 24. Anything to the power 0 is 1.',
  hidden: ['5 3 1', '0 0 13', '0 5 13', '123456789 1000000000000000000 1000000007', '999999999 987654321987654321 999999937'],
  explanation: 'Binary exponentiation: square the base and halve the exponent, multiplying the result in whenever the current bit is 1; reduce mod M after every multiplication (use 64-bit or 128-bit products).', time: 'O(log B)', space: 'O(1)',
});

// ================================================================ MATRICES
problem({
  slug: 'spiral-matrix', title: 'Spiral Order of a Matrix', difficulty: 'medium', topic: 'Matrices',
  statement: 'Print the elements of an R × C matrix in clockwise spiral order, starting from the top-left corner.',
  input: 'First line: R and C. Next R lines: C integers each.', output: 'R·C integers separated by spaces.', constraints: '1 ≤ R, C ≤ 500',
  solve: (s) => { const t = nums(s); const R = t[0], C = t[1]; const g = (i, j) => t[2 + i * C + j]; const out = []; let top = 0, bot = R - 1, l = 0, r = C - 1; while (top <= bot && l <= r) { for (let j = l; j <= r; j++) out.push(g(top, j)); for (let i = top + 1; i <= bot; i++) out.push(g(i, r)); if (top < bot) for (let j = r - 1; j >= l; j--) out.push(g(bot, j)); if (l < r) for (let i = bot - 1; i > top; i--) out.push(g(i, l)); top++; bot--; l++; r--; } return out.join(' '); },
  samples: ['3 3\n1 2 3\n4 5 6\n7 8 9', '3 4\n1 2 3 4\n5 6 7 8\n9 10 11 12'], expect: ['1 2 3 6 9 8 7 4 5', '1 2 3 4 8 12 11 10 9 5 6 7'],
  sampleExplanation: 'Go right along the top row, down the right column, left along the bottom row and up the left column, then repeat on the inner ring.',
  hidden: ['1 1\n5', '1 4\n1 2 3 4', '4 1\n1\n2\n3\n4', '2 3\n1 2 3\n4 5 6', (() => { const r = rng(141); const rows = Array.from({ length: 70 }, () => ints(r, 45, 0, 999).join(' ')); return `70 45\n${rows.join('\n')}`; })()],
  explanation: 'Keep four boundaries (top, bottom, left, right); walk each side and shrink the boundary. Guard the bottom and left walks so a single remaining row or column is not printed twice.', time: 'O(R·C)', space: 'O(1)',
});

problem({
  slug: 'rotate-matrix-90', title: 'Rotate a Square Matrix by 90°', difficulty: 'medium', topic: 'Matrices',
  statement: 'Rotate an N × N matrix 90 degrees clockwise and print it, one row per line.',
  input: 'First line: N. Next N lines: N integers each.', output: 'N lines of N integers.', constraints: '1 ≤ N ≤ 500',
  solve: (s) => { const t = nums(s); const n = t[0]; const g = (i, j) => t[1 + i * n + j]; const out = []; for (let i = 0; i < n; i++) { const row = []; for (let j = 0; j < n; j++) row.push(g(n - 1 - j, i)); out.push(row.join(' ')); } return out.join('\n'); },
  samples: ['3\n1 2 3\n4 5 6\n7 8 9', '1\n5'], expect: ['7 4 1\n8 5 2\n9 6 3', '5'],
  sampleExplanation: 'The first column read bottom to top (7, 4, 1) becomes the first row.',
  hidden: ['2\n1 2\n3 4', '4\n1 2 3 4\n5 6 7 8\n9 10 11 12\n13 14 15 16', (() => { const r = rng(142); const rows = Array.from({ length: 60 }, () => ints(r, 60, -99, 99).join(' ')); return `60\n${rows.join('\n')}`; })()],
  explanation: 'In place: transpose the matrix (swap a[i][j] with a[j][i]) and then reverse every row. Equivalently new[i][j] = old[n−1−j][i].', time: 'O(n²)', space: 'O(1) in place',
});

// ================================================================ TRIES
problem({
  slug: 'prefix-count', title: 'Count Words with a Prefix', difficulty: 'medium', topic: 'Tries',
  statement: 'Given N words and Q query prefixes, print for each query how many of the words start with that prefix.',
  input: 'First line: N and Q. Second line: N words. Next Q lines: one prefix each.', output: 'Q lines, one count per query.', constraints: '1 ≤ N, Q ≤ 10^5, total length of words and prefixes ≤ 10^6, lowercase letters',
  solve: (s) => { const L = lines(s).map((x) => x.trim()).filter(Boolean); const [n, q] = nums(L[0]); const words = L[1].split(/\s+/).slice(0, n); const cnt = new Map(); for (const w of words) for (let i = 1; i <= w.length; i++) { const p = w.slice(0, i); cnt.set(p, (cnt.get(p) || 0) + 1); } return L.slice(2, 2 + q).map((p) => cnt.get(p) || 0).join('\n'); },
  samples: ['4 3\napple app apply bat\nap\nb\nc'], expect: ['3\n1\n0'],
  sampleExplanation: 'apple, app and apply all start with "ap"; only bat starts with "b"; no word starts with "c".',
  hidden: ['1 2\nhello\nhello\nhelloo', '3 2\na a a\na\naa', (() => { const r = rng(143); const g = () => Array.from({ length: 1 + Math.floor(r() * 6) }, () => 'abc'[Math.floor(r() * 3)]).join(''); const w = Array.from({ length: 3000 }, g); const qs = Array.from({ length: 500 }, g); return `3000 500\n${w.join(' ')}\n${qs.join('\n')}`; })()],
  explanation: 'Insert every word into a trie, incrementing a counter on each node it passes. A query walks the prefix and prints the counter of the node it ends on (0 if the path breaks).', time: 'O(total length)', space: 'O(total length)',
});
