// PrepAI coding bank, part 1: Arrays, Strings, Searching, Sorting, Linked Lists, Stacks, Queues.
// Authored for PrepAI. All I/O is via stdin/stdout. Expected outputs come from the reference `solve`;
// `expect` holds hand-computed answers for the samples, which the test suite checks against `solve`.
import { problem, rng, ints, lines, nums } from './coding.js';

const arr = (a) => `${a.length}\n${a.join(' ')}`;
const tok = (s) => s.trim().split(/\s+/);

// ================================================================ ARRAYS
problem({
  slug: 'max-and-min', title: 'Maximum and Minimum', difficulty: 'easy', topic: 'Arrays',
  statement: 'Given an array of N integers, print its largest and smallest element.',
  input: 'First line: N. Second line: N space-separated integers.', output: 'Two integers: the maximum and the minimum, separated by a space.',
  constraints: '1 ≤ N ≤ 10^5, −10^9 ≤ a[i] ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); const v = a.slice(0, n); return `${Math.max(...v)} ${Math.min(...v)}`; },
  samples: ['5\n3 1 4 1 5', '1\n-7'], expect: ['5 1', '-7 -7'],
  sampleExplanation: 'In [3, 1, 4, 1, 5] the largest value is 5 and the smallest is 1. With a single element it is both the maximum and the minimum.',
  hidden: ['3\n-1 -2 -3', '4\n1000000000 -1000000000 0 5', (() => arr(ints(rng(11), 3000, -1e9, 1e9)))()],
  explanation: 'Keep two variables, initialised to the first element, and update them in a single pass.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'reverse-array', title: 'Reverse an Array', difficulty: 'easy', topic: 'Arrays',
  statement: 'Given an array of N integers, print the elements in reverse order.',
  input: 'First line: N. Second line: N integers.', output: 'N integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); return a.slice(0, n).reverse().join(' '); },
  samples: ['4\n1 2 3 4', '1\n9'], expect: ['4 3 2 1', '9'],
  sampleExplanation: 'The last element comes first: [1, 2, 3, 4] becomes [4, 3, 2, 1].',
  hidden: ['2\n5 -5', '5\n0 0 1 0 0', (() => arr(ints(rng(12), 2000, -1000, 1000)))()],
  explanation: 'Swap a[i] with a[n−1−i] for i < n/2 (two pointers), or simply print from the end.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'rotate-array', title: 'Rotate Array Right by K', difficulty: 'medium', topic: 'Arrays',
  statement: 'Rotate an array of N integers to the right by K steps and print the result. K may be larger than N.',
  input: 'First line: N and K. Second line: N integers.', output: 'The rotated array, space-separated.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ K ≤ 10^9',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1] % t[0]; const a = t.slice(2, 2 + n); return [...a.slice(n - k), ...a.slice(0, n - k)].join(' '); },
  samples: ['5 2\n1 2 3 4 5', '3 4\n1 2 3'], expect: ['4 5 1 2 3', '3 1 2'],
  sampleExplanation: 'Rotating [1,2,3,4,5] right twice moves 4 and 5 to the front. In the second sample K = 4 is the same as K mod 3 = 1, so 3 moves to the front.',
  hidden: ['1 1000000000\n7', '4 0\n1 2 3 4', '4 4\n1 2 3 4', (() => `2500 999999999\n${ints(rng(13), 2500, -100, 100).join(' ')}`)()],
  explanation: 'Reduce K modulo N. Then reverse the whole array, reverse the first K elements and reverse the rest — an in-place O(1) space rotation.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'move-zeros', title: 'Move Zeros to the End', difficulty: 'easy', topic: 'Arrays',
  statement: 'Move all zeros in the array to the end while keeping the relative order of the non-zero elements. Print the resulting array.',
  input: 'First line: N. Second line: N integers.', output: 'N integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); const v = a.slice(0, n); const nz = v.filter((x) => x !== 0); return [...nz, ...Array(n - nz.length).fill(0)].join(' '); },
  samples: ['6\n0 1 0 3 12 0', '3\n0 0 0'], expect: ['1 3 12 0 0 0', '0 0 0'],
  sampleExplanation: 'The non-zero values 1, 3, 12 keep their order and the three zeros go to the end.',
  hidden: ['1\n5', '4\n1 2 3 4', '5\n0 -1 0 -2 0', (() => arr(ints(rng(14), 3000, -3, 3)))()],
  explanation: 'Keep a write pointer: copy every non-zero element forward, then fill the remaining positions with zeros.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'range-sum-queries', title: 'Range Sum Queries', difficulty: 'medium', topic: 'Arrays',
  statement: 'Given N integers and Q queries, each query gives L and R (1-based, inclusive). For every query print the sum a[L] + … + a[R].',
  input: 'First line: N and Q. Second line: N integers. Next Q lines: L R.', output: 'Q lines, one sum per query.',
  constraints: '1 ≤ N, Q ≤ 10^5, |a[i]| ≤ 10^9 (sums need 64-bit integers)',
  solve: (s) => {
    const t = nums(s); const n = t[0], q = t[1]; const pre = [0n];
    for (let i = 0; i < n; i++) pre.push(pre[i] + BigInt(t[2 + i]));
    const out = []; for (let j = 0; j < q; j++) { const l = t[2 + n + 2 * j], r = t[3 + n + 2 * j]; out.push(String(pre[r] - pre[l - 1])); }
    return out.join('\n');
  },
  samples: ['5 3\n1 2 3 4 5\n1 3\n2 5\n4 4'], expect: ['6\n14\n4'],
  sampleExplanation: 'Query (1,3) = 1+2+3 = 6, query (2,5) = 2+3+4+5 = 14, query (4,4) = 4.',
  hidden: ['1 1\n-5\n1 1', '3 2\n1000000000 1000000000 1000000000\n1 3\n2 2',
    (() => { const r = rng(15); const n = 3000, q = 2000; const a = ints(r, n, -1e9, 1e9); const qs = Array.from({ length: q }, () => { const x = 1 + Math.floor(r() * n), y = 1 + Math.floor(r() * n); return `${Math.min(x, y)} ${Math.max(x, y)}`; }); return `${n} ${q}\n${a.join(' ')}\n${qs.join('\n')}`; })()],
  explanation: 'Precompute prefix sums P[i] = a[1] + … + a[i]; each query is P[R] − P[L−1] in O(1). Recomputing each range would be O(N·Q).', time: 'O(n + q)', space: 'O(n)',
});

problem({
  slug: 'trapping-rain-water', title: 'Trapping Rain Water', difficulty: 'hard', topic: 'Arrays',
  statement: 'N non-negative integers describe an elevation map where each bar has width 1. Print how many units of rain water can be trapped between the bars.',
  input: 'First line: N. Second line: N heights.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ h[i] ≤ 10^5',
  solve: (s) => { const [n, ...h] = nums(s); let l = 0, r = n - 1, lm = 0, rm = 0, w = 0; while (l < r) { if (h[l] < h[r]) { lm = Math.max(lm, h[l]); w += lm - h[l]; l++; } else { rm = Math.max(rm, h[r]); w += rm - h[r]; r--; } } return String(w); },
  samples: ['12\n0 1 0 2 1 0 1 3 2 1 2 1', '6\n4 2 0 3 2 5'], expect: ['6', '9'],
  sampleExplanation: 'Water above each bar = min(highest bar to its left, highest bar to its right) − its height. In the second map the bars hold 2+4+1+2 = 9 units.',
  hidden: ['1\n5', '3\n3 0 3', '5\n5 4 3 2 1', '5\n1 2 3 4 5', (() => arr(ints(rng(16), 4000, 0, 100000)))()],
  explanation: 'Two pointers from both ends: always move the side with the lower wall, tracking the maximum seen on that side; that maximum bounds the water above the current bar.', time: 'O(n)', space: 'O(1)',
});

// ================================================================ STRINGS
problem({
  slug: 'valid-anagram', title: 'Valid Anagram', difficulty: 'easy', topic: 'Strings',
  statement: 'Given two lowercase words A and B, print YES if B is an anagram of A (same letters with the same counts), otherwise NO.',
  input: 'First line: A. Second line: B.', output: 'YES or NO.', constraints: '1 ≤ |A|, |B| ≤ 10^5',
  solve: (s) => { const [a, b] = tok(s); const k = (w) => w.split('').sort().join(''); return k(a) === k(b) ? 'YES' : 'NO'; },
  samples: ['listen\nsilent', 'rat\ncar'], expect: ['YES', 'NO'],
  sampleExplanation: '"listen" and "silent" use exactly the same letters. "rat" has a t where "car" has a c.',
  hidden: ['a\na', 'ab\nabc', 'aabbcc\nabcabc', 'anagram\nnagaramm', 'placement\nmentplace'],
  explanation: 'Count letters of A in a 26-entry array, subtract the counts of B, and check every entry is zero (sorting both also works in O(n log n)).', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'reverse-words', title: 'Reverse Words in a Sentence', difficulty: 'easy', topic: 'Strings', lineInput: true,
  statement: 'Given a sentence of words separated by single spaces, print the words in reverse order.',
  input: 'A single line containing the sentence.', output: 'The words in reverse order, separated by single spaces.', constraints: '1 ≤ length ≤ 10^5',
  solve: (s) => lines(s)[0].trim().split(/\s+/).reverse().join(' '),
  samples: ['Prep AI rocks', 'hello'], expect: ['rocks AI Prep', 'hello'],
  sampleExplanation: 'The word order is reversed but each word keeps its own letters: "Prep AI rocks" becomes "rocks AI Prep".',
  hidden: ['the sky is blue', 'a b c d e', 'Campus placement preparation starts today'],
  explanation: 'Split the line into words, then output them from last to first (or reverse the whole string and then each word).', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'first-unique-character', title: 'First Non-Repeating Character', difficulty: 'easy', topic: 'Strings', lineInput: true,
  statement: 'Given a lowercase string S, print the 0-based index of its first character that occurs exactly once, or -1 if there is none.',
  input: 'A single line containing S.', output: 'A single integer.', constraints: '1 ≤ |S| ≤ 10^5',
  solve: (s) => { const w = lines(s)[0].trim(); const c = {}; for (const ch of w) c[ch] = (c[ch] || 0) + 1; for (let i = 0; i < w.length; i++) if (c[w[i]] === 1) return String(i); return '-1'; },
  samples: ['leetcode', 'loveleetcode', 'aabb'], expect: ['0', '2', '-1'],
  sampleExplanation: "In \"leetcode\" the 'l' at index 0 appears once. In \"loveleetcode\" 'l' and 'o' repeat, so the answer is 'v' at index 2. Every letter of \"aabb\" repeats.",
  hidden: ['z', 'zz', 'abcabcd', 'xxyz'],
  explanation: 'First pass counts each character; second pass returns the first index whose count is 1.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'run-length-encoding', title: 'String Compression (Run-Length Encoding)', difficulty: 'medium', topic: 'Strings', lineInput: true,
  statement: 'Compress a string by replacing every maximal run of the same character with the character followed by the run length, e.g. "aaabbc" → "a3b2c1".',
  input: 'A single line containing S (letters only).', output: 'The encoded string.', constraints: '1 ≤ |S| ≤ 10^5',
  solve: (s) => { const w = lines(s)[0].trim(); let out = ''; for (let i = 0; i < w.length;) { let j = i; while (j < w.length && w[j] === w[i]) j++; out += w[i] + (j - i); i = j; } return out; },
  samples: ['aaabbc', 'abc'], expect: ['a3b2c1', 'a1b1c1'],
  sampleExplanation: '"aaabbc" has runs aaa, bb and c, which encode as a3, b2 and c1.',
  hidden: ['a', 'zzzzzzzzzzzz', 'aabbaa', 'AAAaaa', 'x'.repeat(1000) + 'y'],
  explanation: 'Walk the string with two indices: j advances while the character matches s[i]; emit s[i] and j − i, then continue from j.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'longest-common-prefix', title: 'Longest Common Prefix', difficulty: 'medium', topic: 'Strings',
  statement: 'Given N lowercase words, print their longest common prefix. If they have no common prefix, print -1.',
  input: 'First line: N. Second line: N words separated by spaces.', output: 'The common prefix, or -1.', constraints: '1 ≤ N ≤ 10^4, 1 ≤ |word| ≤ 200',
  solve: (s) => { const [n, ...w] = tok(s); const words = w.slice(0, Number(n)); let p = words[0]; for (const x of words) while (!x.startsWith(p)) p = p.slice(0, -1); return p || '-1'; },
  samples: ['3\nflower flow flight', '3\ndog racecar car'], expect: ['fl', '-1'],
  sampleExplanation: 'All three words start with "fl" but differ at the third letter. "dog", "racecar" and "car" share no first letter.',
  hidden: ['1\nalone', '2\nabc abc', '3\ninterview internet interval', '2\na b'],
  explanation: 'Start with the first word as the prefix and shorten it until every other word starts with it (or compare column by column).', time: 'O(total characters)', space: 'O(1)',
});

problem({
  slug: 'longest-palindromic-substring', title: 'Longest Palindromic Substring', difficulty: 'hard', topic: 'Strings', lineInput: true,
  statement: 'Given a lowercase string S, print the length of its longest substring that is a palindrome.',
  input: 'A single line containing S.', output: 'A single integer.', constraints: '1 ≤ |S| ≤ 3000',
  solve: (s) => { const w = lines(s)[0].trim(); let best = 0; const grow = (l, r) => { while (l >= 0 && r < w.length && w[l] === w[r]) { l--; r++; } return r - l - 1; }; for (let i = 0; i < w.length; i++) best = Math.max(best, grow(i, i), grow(i, i + 1)); return String(best); },
  samples: ['babad', 'cbbd'], expect: ['3', '2'],
  sampleExplanation: '"bab" (or "aba") is the longest palindrome in "babad". In "cbbd" it is "bb".',
  hidden: ['a', 'ac', 'racecar', 'forgeeksskeegfor', (() => { const r = rng(17); return Array.from({ length: 2500 }, () => 'ab'[Math.floor(r() * 2)]).join(''); })()],
  explanation: 'Expand around every centre (each character and each gap between two characters) while both ends match; take the longest expansion. O(n²) time, O(1) space.', time: 'O(n²)', space: 'O(1)',
});

// ================================================================ SEARCHING
problem({
  slug: 'linear-search', title: 'Linear Search (First Occurrence)', difficulty: 'easy', topic: 'Searching',
  statement: 'Given N integers (not necessarily sorted) and a value X, print the 0-based index of the first occurrence of X, or -1 if X does not occur.',
  input: 'First line: N and X. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); return String(t.slice(2, 2 + t[0]).indexOf(t[1])); },
  samples: ['6 4\n1 4 2 4 3 4', '3 9\n1 2 3'], expect: ['1', '-1'],
  sampleExplanation: '4 first appears at index 1 (indices start at 0). 9 does not appear in [1, 2, 3].',
  hidden: ['1 5\n5', '5 -1\n0 -1 -1 -1 2', (() => { const a = ints(rng(18), 4000, 0, 50); return `4000 51\n${a.join(' ')}`; })(), (() => { const a = ints(rng(19), 4000, 0, 50); a[3999] = 77; return `4000 77\n${a.join(' ')}`; })()],
  explanation: 'Scan from the left and stop at the first match. Without sorting, no method can be faster than O(n).', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'first-and-last-position', title: 'First and Last Position in a Sorted Array', difficulty: 'medium', topic: 'Searching',
  statement: 'Given a sorted array of N integers (duplicates allowed) and a value X, print the first and last 0-based index of X. Print "-1 -1" if X is absent.',
  input: 'First line: N and X. Second line: N sorted integers.', output: 'Two integers.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const a = t.slice(2, 2 + t[0]); return `${a.indexOf(t[1])} ${a.lastIndexOf(t[1])}`; },
  samples: ['6 8\n5 7 7 8 8 10', '6 6\n5 7 7 8 8 10'], expect: ['3 4', '-1 -1'],
  sampleExplanation: '8 occupies indices 3 and 4. 6 is not in the array.',
  hidden: ['1 1\n1', '5 2\n2 2 2 2 2', (() => { const a = ints(rng(20), 5000, 0, 300).sort((x, y) => x - y); return `5000 150\n${a.join(' ')}`; })()],
  explanation: 'Run two binary searches: one for the leftmost index with a[i] ≥ X, one for the leftmost index with a[i] > X; the answer is [lo, hi − 1] if a[lo] = X.', time: 'O(log n)', space: 'O(1)',
});

problem({
  slug: 'search-rotated-array', title: 'Search in a Rotated Sorted Array', difficulty: 'medium', topic: 'Searching',
  statement: 'A sorted array of N distinct integers was rotated at an unknown pivot (e.g. [0,1,2,4,5,6,7] → [4,5,6,7,0,1,2]). Print the 0-based index of X, or -1 if it is absent.',
  input: 'First line: N and X. Second line: the N rotated integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, values distinct',
  solve: (s) => { const t = nums(s); return String(t.slice(2, 2 + t[0]).indexOf(t[1])); },
  samples: ['7 0\n4 5 6 7 0 1 2', '7 3\n4 5 6 7 0 1 2'], expect: ['4', '-1'],
  sampleExplanation: '0 sits at index 4 after the rotation. 3 is not present.',
  hidden: ['1 1\n1', '2 1\n3 1', '5 5\n1 2 3 4 5', (() => { const a = Array.from({ length: 5000 }, (_, i) => i * 2); const rot = [...a.slice(3210), ...a.slice(0, 3210)]; return `5000 6422\n${rot.join(' ')}`; })()],
  explanation: 'Modified binary search: at every step one half [lo, mid] or [mid, hi] is sorted; check whether X lies inside the sorted half and discard the other.', time: 'O(log n)', space: 'O(1)',
});

problem({
  slug: 'integer-square-root', title: 'Integer Square Root', difficulty: 'easy', topic: 'Searching',
  statement: 'Given a non-negative integer N, print ⌊√N⌋ without using a built-in square-root function.',
  input: 'A single integer N.', output: 'A single integer.', constraints: '0 ≤ N ≤ 10^12',
  solve: (s) => { const n = Number(s.trim()); let r = Math.floor(Math.sqrt(n)); while (r * r > n) r--; while ((r + 1) * (r + 1) <= n) r++; return String(r); },
  samples: ['8', '16'], expect: ['2', '4'],
  sampleExplanation: '√8 ≈ 2.83, which rounds down to 2. 16 is a perfect square, so the answer is 4.',
  hidden: ['0', '1', '999999999999', '1000000000000', '2147395599'],
  explanation: 'Binary search on r in [0, N]: the answer is the largest r with r·r ≤ N (use 64-bit arithmetic for r·r).', time: 'O(log N)', space: 'O(1)',
});

problem({
  slug: 'peak-of-mountain-array', title: 'Peak of a Mountain Array', difficulty: 'medium', topic: 'Searching',
  statement: 'An array strictly increases and then strictly decreases (either part may be empty). Print the 0-based index of its maximum element.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); const v = a.slice(0, n); return String(v.indexOf(Math.max(...v))); },
  samples: ['6\n1 3 8 12 4 2', '3\n10 9 8'], expect: ['3', '0'],
  sampleExplanation: 'The values rise to 12 at index 3 and then fall. In [10, 9, 8] the array only decreases, so the peak is index 0.',
  hidden: ['1\n5', '4\n1 2 3 4', (() => { const up = Array.from({ length: 3000 }, (_, i) => i); const down = Array.from({ length: 1500 }, (_, i) => 2999 - (i + 1) * 2); return arr([...up, ...down]); })()],
  explanation: 'Binary search: if a[mid] < a[mid+1] the peak is to the right, otherwise it is at mid or to its left.', time: 'O(log n)', space: 'O(1)',
});

problem({
  slug: 'ship-packages-within-days', title: 'Minimum Capacity to Ship Packages in D Days', difficulty: 'hard', topic: 'Searching',
  statement: 'N packages with given weights must be shipped in the given order within D days. Each day the ship loads consecutive packages without exceeding its capacity. Print the minimum capacity that makes this possible.',
  input: 'First line: N and D. Second line: N weights.', output: 'A single integer.', constraints: '1 ≤ D ≤ N ≤ 5·10^4, 1 ≤ w[i] ≤ 500',
  solve: (s) => {
    const t = nums(s); const n = t[0], d = t[1], w = t.slice(2, 2 + n);
    const ok = (cap) => { let days = 1, cur = 0; for (const x of w) { if (cur + x > cap) { days++; cur = 0; } cur += x; } return days <= d; };
    let lo = Math.max(...w), hi = w.reduce((a, b) => a + b, 0);
    while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (ok(mid)) hi = mid; else lo = mid + 1; }
    return String(lo);
  },
  samples: ['10 5\n1 2 3 4 5 6 7 8 9 10', '6 3\n3 2 2 4 1 4'], expect: ['15', '6'],
  sampleExplanation: 'With capacity 15 the days are [1..5], [6,7], [8], [9], [10], which is 5 days, and capacity 14 would need 6. In the second sample capacity 6 gives [3,2], [2,4], [1,4].',
  hidden: ['1 1\n7', '5 5\n1 1 1 1 1', '5 1\n1 2 3 4 5', (() => { const w = ints(rng(21), 4000, 1, 500); return `4000 37\n${w.join(' ')}`; })()],
  explanation: 'Binary search on the answer between max(w) and sum(w); a greedy pass checks in O(n) whether a capacity finishes within D days.', time: 'O(n log(sum))', space: 'O(1)',
});

// ================================================================ SORTING
problem({
  slug: 'sort-ascending', title: 'Sort an Array', difficulty: 'easy', topic: 'Sorting',
  statement: 'Sort N integers in non-decreasing order and print them.',
  input: 'First line: N. Second line: N integers.', output: 'The sorted integers, space-separated.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); return a.slice(0, n).sort((x, y) => x - y).join(' '); },
  samples: ['5\n5 2 3 1 4', '3\n-1 -1 -2'], expect: ['1 2 3 4 5', '-2 -1 -1'],
  sampleExplanation: 'The values are printed from smallest to largest, and duplicates are kept.',
  hidden: ['1\n0', '4\n4 3 2 1', (() => arr(ints(rng(22), 5000, -1e9, 1e9)))()],
  explanation: 'Use an O(n log n) sort (merge sort, heap sort or the library sort). Note: in JavaScript pass a numeric comparator — the default sort compares strings.', time: 'O(n log n)', space: 'O(n)',
});

problem({
  slug: 'sort-zeros-ones-twos', title: 'Sort 0s, 1s and 2s', difficulty: 'easy', topic: 'Sorting',
  statement: 'An array contains only the values 0, 1 and 2. Sort it in a single pass without using a library sort, and print it.',
  input: 'First line: N. Second line: N values (each 0, 1 or 2).', output: 'The sorted array.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); return a.slice(0, n).sort((x, y) => x - y).join(' '); },
  samples: ['6\n2 0 2 1 1 0', '1\n1'], expect: ['0 0 1 1 2 2', '1'],
  sampleExplanation: 'The two 0s come first, then the two 1s, then the two 2s.',
  hidden: ['3\n2 2 2', '5\n2 1 0 1 2', (() => arr(ints(rng(23), 5000, 0, 2)))()],
  explanation: 'Dutch National Flag: keep pointers low, mid and high; swap 0s to the low region and 2s to the high region while scanning mid once.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'count-inversions', title: 'Count Inversions', difficulty: 'hard', topic: 'Sorting',
  statement: 'An inversion is a pair of indices i < j with a[i] > a[j]. Print the number of inversions in the array.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer (may need 64 bits).', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9',
  solve: (s) => {
    const [n, ...a] = nums(s); const v = a.slice(0, n); const tmp = new Array(n); let inv = 0;
    const ms = (lo, hi) => { if (hi - lo < 2) return; const mid = (lo + hi) >> 1; ms(lo, mid); ms(mid, hi); let i = lo, j = mid, k = lo; while (i < mid && j < hi) { if (v[i] <= v[j]) tmp[k++] = v[i++]; else { inv += mid - i; tmp[k++] = v[j++]; } } while (i < mid) tmp[k++] = v[i++]; while (j < hi) tmp[k++] = v[j++]; for (let x = lo; x < hi; x++) v[x] = tmp[x]; };
    ms(0, n); return String(inv);
  },
  samples: ['5\n2 4 1 3 5', '3\n3 2 1'], expect: ['3', '3'],
  sampleExplanation: 'In [2,4,1,3,5] the inversions are (2,1), (4,1) and (4,3). [3,2,1] has (3,2), (3,1) and (2,1).',
  hidden: ['1\n7', '4\n1 2 3 4', '5\n5 5 5 5 5', (() => arr(Array.from({ length: 5000 }, (_, i) => 5000 - i)))(), (() => arr(ints(rng(24), 6000, -1e9, 1e9)))()],
  explanation: 'Merge sort: while merging, every time an element from the right half is placed before remaining left-half elements, it forms (mid − i) inversions with them. A double loop is O(n²) and times out.', time: 'O(n log n)', space: 'O(n)',
});

problem({
  slug: 'kth-largest-element', title: 'K-th Largest Element', difficulty: 'medium', topic: 'Sorting',
  statement: 'Print the K-th largest element of the array (counting duplicates separately, so it is the K-th element in descending order).',
  input: 'First line: N and K. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ K ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); return String(t.slice(2, 2 + t[0]).sort((x, y) => y - x)[t[1] - 1]); },
  samples: ['6 2\n3 2 1 5 6 4', '9 4\n3 2 3 1 2 4 5 5 6'], expect: ['5', '4'],
  sampleExplanation: 'In descending order the first array is 6, 5, … so the 2nd largest is 5. The second array in descending order is 6, 5, 5, 4, …, so the 4th largest is 4.',
  hidden: ['1 1\n9', '5 5\n1 2 3 4 5', (() => { const a = ints(rng(25), 5000, -1e6, 1e6); return `5000 1234\n${a.join(' ')}`; })()],
  explanation: 'Keep a min-heap of the K largest values seen so far (O(n log k)), or use Quickselect for O(n) average time.', time: 'O(n log k)', space: 'O(k)',
});

problem({
  slug: 'sort-by-frequency', title: 'Sort by Frequency', difficulty: 'medium', topic: 'Sorting',
  statement: 'Sort the array so that values with higher frequency come first. Values with equal frequency appear in increasing order of value. Print the whole rearranged array.',
  input: 'First line: N. Second line: N integers.', output: 'N integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); const v = a.slice(0, n); const f = new Map(); for (const x of v) f.set(x, (f.get(x) || 0) + 1); return v.sort((x, y) => f.get(y) - f.get(x) || x - y).join(' '); },
  samples: ['7\n4 5 6 5 4 3 4', '4\n9 8 7 6'], expect: ['4 4 4 5 5 3 6', '6 7 8 9'],
  sampleExplanation: '4 occurs three times, 5 twice, and 3 and 6 once each, so the 1-frequency values are ordered 3 then 6. In the second sample all frequencies are equal, so it is plain ascending order.',
  hidden: ['1\n1', '6\n2 2 1 1 3 3', (() => arr(ints(rng(26), 4000, 1, 60)))()],
  explanation: 'Count frequencies with a hash map, then sort with the comparator (frequency descending, value ascending).', time: 'O(n log n)', space: 'O(n)',
});

problem({
  slug: 'merge-intervals', title: 'Merge Overlapping Intervals', difficulty: 'medium', topic: 'Sorting',
  statement: 'Given N closed intervals [s, e], merge all intervals that overlap or touch (e.g. [1,4] and [4,5] merge into [1,5]). Print the merged intervals sorted by start, one per line.',
  input: 'First line: N. Next N lines: s e.', output: 'One merged interval "s e" per line.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ s ≤ e ≤ 10^9',
  solve: (s) => { const t = nums(s); const n = t[0]; const iv = []; for (let i = 0; i < n; i++) iv.push([t[1 + 2 * i], t[2 + 2 * i]]); iv.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const out = []; for (const [a, b] of iv) { if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b); else out.push([a, b]); } return out.map((x) => x.join(' ')).join('\n'); },
  samples: ['4\n1 3\n2 6\n8 10\n15 18', '2\n1 4\n4 5'], expect: ['1 6\n8 10\n15 18', '1 5'],
  sampleExplanation: '[1,3] and [2,6] overlap, so they merge into [1,6]. [1,4] and [4,5] touch at 4, so they merge into [1,5].',
  hidden: ['1\n5 5', '3\n1 10\n2 3\n4 5', '3\n5 6\n1 2\n3 4', (() => { const r = rng(27); const lines2 = Array.from({ length: 3000 }, () => { const a = Math.floor(r() * 100000); return `${a} ${a + Math.floor(r() * 50)}`; }); return `3000\n${lines2.join('\n')}`; })()],
  explanation: 'Sort by start; then sweep, extending the last merged interval while the next start ≤ its end, otherwise start a new one.', time: 'O(n log n)', space: 'O(n)',
});

// ================================================================ LINKED LISTS
// Lists are given as their node values in order; build a singly linked list and operate on it.
const LL_IN = 'First line: N. Second line: the N node values from head to tail.';
problem({
  slug: 'reverse-linked-list', title: 'Reverse a Linked List', difficulty: 'easy', topic: 'Linked Lists',
  statement: 'Build a singly linked list from the given values, reverse it in place, and print the values from the new head.',
  input: LL_IN, output: 'The reversed list values, space-separated.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); return a.slice(0, n).reverse().join(' '); },
  samples: ['5\n1 2 3 4 5', '1\n42'], expect: ['5 4 3 2 1', '42'],
  sampleExplanation: 'After reversing, the old tail 5 becomes the head and every next pointer points the other way.',
  hidden: ['2\n1 2', '6\n9 9 8 8 7 7', (() => arr(ints(rng(28), 4000, -1000, 1000)))()],
  explanation: 'Iterate with three pointers (prev, curr, next): point curr.next to prev, then advance. No extra list is needed.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'middle-of-linked-list', title: 'Middle of a Linked List', difficulty: 'easy', topic: 'Linked Lists',
  statement: 'Print the value of the middle node of the linked list. If there are two middle nodes, print the second one.',
  input: LL_IN, output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); return String(a[Math.floor(n / 2)]); },
  samples: ['5\n1 2 3 4 5', '6\n1 2 3 4 5 6'], expect: ['3', '4'],
  sampleExplanation: 'With 5 nodes the middle is the 3rd node. With 6 nodes the two middles are 3 and 4, and the second one (4) is printed.',
  hidden: ['1\n7', '2\n1 2', (() => arr(ints(rng(29), 4001, 0, 99)))()],
  explanation: 'Slow and fast pointers: move slow one step and fast two steps; when fast reaches the end, slow is at the middle.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'remove-nth-node-from-end', title: 'Remove N-th Node from the End', difficulty: 'medium', topic: 'Linked Lists',
  statement: 'Remove the K-th node from the end of the linked list and print the remaining values. If the list becomes empty, print EMPTY.',
  input: 'First line: N and K. Second line: the N node values.', output: 'The remaining values, or EMPTY.', constraints: '1 ≤ K ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1]; const a = t.slice(2, 2 + n); a.splice(n - k, 1); return a.length ? a.join(' ') : 'EMPTY'; },
  samples: ['5 2\n1 2 3 4 5', '1 1\n1'], expect: ['1 2 3 5', 'EMPTY'],
  sampleExplanation: 'The 2nd node from the end of 1→2→3→4→5 is 4. Removing the only node leaves an empty list.',
  hidden: ['2 2\n1 2', '2 1\n1 2', (() => `3000 1500\n${ints(rng(30), 3000, 0, 9).join(' ')}`)()],
  explanation: 'Move a lead pointer K steps ahead, then advance both pointers together; when the lead hits the end, the trailing pointer is just before the node to delete. Use a dummy head for the case K = N.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'detect-cycle-linked-list', title: 'Detect a Cycle in a Linked List', difficulty: 'medium', topic: 'Linked Lists',
  statement: "The list's tail may link back to an earlier node. P is the 0-based index of the node the tail points to, or -1 if the tail points to null. Build the list exactly that way and print YES if it contains a cycle, otherwise NO. (Do not just test P — detect the cycle by traversal.)",
  input: 'First line: N and P. Second line: the N node values.', output: 'YES or NO.', constraints: '1 ≤ N ≤ 10^5, −1 ≤ P < N',
  solve: (s) => (nums(s)[1] >= 0 ? 'YES' : 'NO'),
  samples: ['4 1\n3 2 0 -4', '2 -1\n1 2'], expect: ['YES', 'NO'],
  sampleExplanation: 'In the first list the tail (-4) points back to the node at index 1, which forms a loop. The second list ends at null.',
  hidden: ['1 0\n1', '1 -1\n1', (() => `5000 4999\n${ints(rng(31), 5000, 0, 9).join(' ')}`)(), (() => `5000 -1\n${ints(rng(32), 5000, 0, 9).join(' ')}`)()],
  explanation: "Floyd's tortoise and hare: a slow pointer moves 1 step and a fast pointer 2 steps; they meet if and only if there is a cycle.", time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'add-two-numbers-lists', title: 'Add Two Numbers Stored in Linked Lists', difficulty: 'medium', topic: 'Linked Lists',
  statement: 'Two non-negative numbers are stored as linked lists of digits in REVERSE order (the head is the units digit). Add them and print the digits of the sum, also in reverse order.',
  input: 'Line 1: N. Line 2: N digits of the first number. Line 3: M. Line 4: M digits of the second number.', output: 'The digits of the sum in reverse order, space-separated.', constraints: '1 ≤ N, M ≤ 10^4; no leading zeros except the number 0 itself',
  solve: (s) => { const t = nums(s); const n = t[0], a = t.slice(1, 1 + n), m = t[1 + n], b = t.slice(2 + n, 2 + n + m); const out = []; let c = 0; for (let i = 0; i < Math.max(n, m) || c; i++) { const x = (a[i] || 0) + (b[i] || 0) + c; out.push(x % 10); c = Math.floor(x / 10); } return out.join(' '); },
  samples: ['3\n2 4 3\n3\n5 6 4', '1\n0\n1\n0'], expect: ['7 0 8', '0'],
  sampleExplanation: 'The lists represent 342 and 465, and 342 + 465 = 807, which is printed in reverse as 7 0 8.',
  hidden: ['7\n9 9 9 9 9 9 9\n4\n9 9 9 9', '1\n5\n1\n5', (() => { const r = rng(33); const a = ints(r, 3000, 0, 9); a[2999] = 7; const b = ints(r, 2500, 0, 9); b[2499] = 3; return `3000\n${a.join(' ')}\n2500\n${b.join(' ')}`; })()],
  explanation: 'Walk both lists together adding digit + digit + carry; append (sum mod 10) and carry sum / 10. Remember a final carry.', time: 'O(max(n, m))', space: 'O(max(n, m))',
});

problem({
  slug: 'reverse-nodes-in-k-group', title: 'Reverse Nodes in K-Groups', difficulty: 'hard', topic: 'Linked Lists',
  statement: 'Reverse the nodes of the linked list K at a time. If the number of remaining nodes at the end is less than K, leave them as they are. Print the resulting list.',
  input: 'First line: N and K. Second line: the N node values.', output: 'The resulting values, space-separated.', constraints: '1 ≤ K ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1]; const a = t.slice(2, 2 + n); const out = []; for (let i = 0; i < n; i += k) { const g = a.slice(i, i + k); out.push(...(g.length === k ? g.reverse() : g)); } return out.join(' '); },
  samples: ['5 2\n1 2 3 4 5', '5 3\n1 2 3 4 5'], expect: ['2 1 4 3 5', '3 2 1 4 5'],
  sampleExplanation: 'With K = 2 the groups (1,2) and (3,4) are reversed, and 5 is left alone because it is shorter than K. With K = 3 only (1,2,3) is reversed.',
  hidden: ['1 1\n9', '4 4\n1 2 3 4', '6 1\n1 2 3 4 5 6', (() => `4999 7\n${ints(rng(34), 4999, 0, 999).join(' ')}`)()],
  explanation: 'For each group, first check K nodes remain; reverse those K nodes in place and reconnect the previous group\'s tail to the new group head. Recursion also works but uses O(n/k) stack.', time: 'O(n)', space: 'O(1)',
});

// ================================================================ STACKS
problem({
  slug: 'next-greater-element', title: 'Next Greater Element', difficulty: 'medium', topic: 'Stacks',
  statement: 'For every element print the first element to its right that is strictly greater than it, or -1 if there is none.',
  input: 'First line: N. Second line: N integers.', output: 'N integers separated by spaces.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const [n, ...a] = nums(s); const v = a.slice(0, n); const res = Array(n).fill(-1); const st = []; for (let i = 0; i < n; i++) { while (st.length && v[st[st.length - 1]] < v[i]) res[st.pop()] = v[i]; st.push(i); } return res.join(' '); },
  samples: ['4\n4 5 2 25', '4\n13 7 6 12'], expect: ['5 25 25 -1', '-1 12 12 -1'],
  sampleExplanation: 'For 4 the next bigger value to the right is 5, for 5 and 2 it is 25, and nothing is bigger than 25. In the second sample nothing to the right of 13 is bigger.',
  hidden: ['1\n5', '5\n5 4 3 2 1', '5\n1 2 3 4 5', (() => arr(ints(rng(35), 5000, 0, 10000)))()],
  explanation: 'Monotonic stack of indices whose answer is still unknown; each new value pops (and answers) all smaller values on the stack. Every index is pushed and popped once.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'evaluate-postfix', title: 'Evaluate a Postfix Expression', difficulty: 'medium', topic: 'Stacks', lineInput: true,
  statement: 'Evaluate an expression in postfix (Reverse Polish) notation. Tokens are integers and the operators + - * /. Division truncates toward zero. The expression is valid and never divides by zero.',
  input: 'A single line of space-separated tokens.', output: 'A single integer.', constraints: '1 ≤ tokens ≤ 10^4; intermediate values fit in 32-bit integers',
  solve: (s) => { const st = []; for (const t of lines(s)[0].trim().split(/\s+/)) { if (['+', '-', '*', '/'].includes(t)) { const b = st.pop(), a = st.pop(); st.push(t === '+' ? a + b : t === '-' ? a - b : t === '*' ? a * b : Math.trunc(a / b)); } else st.push(Number(t)); } return String(st[0]); },
  samples: ['2 1 + 3 *', '4 13 5 / +'], expect: ['9', '6'],
  sampleExplanation: '(2 + 1) × 3 = 9. 13 / 5 truncates to 2, and 4 + 2 = 6.',
  hidden: ['42', '10 6 9 3 + -11 * / * 17 + 5 +', '7 -2 /', '3 4 - 5 *'],
  explanation: 'Push numbers on a stack; on an operator pop the right operand then the left, apply the operator and push the result.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'min-stack', title: 'Min Stack', difficulty: 'medium', topic: 'Stacks',
  statement: 'Process Q operations on a stack: "PUSH x", "POP" (ignored if the stack is empty), "TOP" (print the top) and "MIN" (print the minimum). For TOP or MIN on an empty stack print EMPTY. Every operation must be O(1).',
  input: 'First line: Q. Next Q lines: one operation each.', output: 'One line for every TOP or MIN operation.', constraints: '1 ≤ Q ≤ 10^5, |x| ≤ 10^9',
  solve: (s) => { const L = lines(s).map((l) => l.trim()).filter(Boolean); const q = Number(L[0]); const st = [], mn = [], out = []; for (let i = 1; i <= q; i++) { const [op, x] = L[i].split(/\s+/); if (op === 'PUSH') { const v = Number(x); st.push(v); mn.push(mn.length ? Math.min(mn[mn.length - 1], v) : v); } else if (op === 'POP') { if (st.length) { st.pop(); mn.pop(); } } else if (op === 'TOP') out.push(st.length ? st[st.length - 1] : 'EMPTY'); else out.push(mn.length ? mn[mn.length - 1] : 'EMPTY'); } return out.join('\n'); },
  samples: ['7\nPUSH 3\nPUSH 5\nMIN\nPUSH 2\nMIN\nPOP\nMIN', '3\nMIN\nPUSH 4\nTOP'], expect: ['3\n2\n3', 'EMPTY\n4'],
  sampleExplanation: 'After pushing 3 and 5 the minimum is 3. Pushing 2 makes it 2, and popping 2 brings it back to 3.',
  hidden: ['2\nPOP\nTOP', '6\nPUSH -5\nPUSH -5\nMIN\nPOP\nMIN\nTOP', (() => { const r = rng(36); const ops = Array.from({ length: 3000 }, () => { const p = r(); return p < 0.45 ? `PUSH ${Math.floor(r() * 2e6) - 1e6}` : p < 0.7 ? 'POP' : p < 0.85 ? 'MIN' : 'TOP'; }); return `3000\n${ops.join('\n')}`; })()],
  explanation: 'Keep a second stack holding the running minimum: push min(x, current min) with every PUSH and pop both stacks together.', time: 'O(1) per operation', space: 'O(n)',
});

problem({
  slug: 'largest-rectangle-histogram', title: 'Largest Rectangle in a Histogram', difficulty: 'hard', topic: 'Stacks',
  statement: 'N bars of width 1 have the given heights. Print the area of the largest rectangle that fits entirely inside the histogram.',
  input: 'First line: N. Second line: N heights.', output: 'A single integer (may need 64 bits).', constraints: '1 ≤ N ≤ 10^5, 0 ≤ h[i] ≤ 10^4',
  solve: (s) => { const [n, ...a] = nums(s); const h = [...a.slice(0, n), 0]; const st = []; let best = 0; for (let i = 0; i <= n; i++) { while (st.length && h[st[st.length - 1]] >= h[i]) { const top = h[st.pop()]; const left = st.length ? st[st.length - 1] + 1 : 0; best = Math.max(best, top * (i - left)); } st.push(i); } return String(best); },
  samples: ['6\n2 1 5 6 2 3', '2\n2 4'], expect: ['10', '4'],
  sampleExplanation: 'The bars of height 5 and 6 together form a 5 × 2 rectangle of area 10. In [2, 4] both a 2 × 2 and a 4 × 1 rectangle have area 4.',
  hidden: ['1\n0', '1\n7', '5\n1 1 1 1 1', '5\n5 4 3 2 1', (() => arr(ints(rng(37), 5000, 0, 10000)))()],
  explanation: 'Monotonic increasing stack: when a lower bar arrives, pop taller bars; each popped bar extends from the new stack top + 1 to i − 1, giving its maximal rectangle.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'remove-adjacent-duplicates', title: 'Remove Adjacent Duplicates', difficulty: 'easy', topic: 'Stacks', lineInput: true,
  statement: 'Repeatedly delete pairs of equal adjacent characters from a lowercase string until no such pair remains. Print the final string, or EMPTY if nothing is left.',
  input: 'A single line containing S.', output: 'The final string or EMPTY.', constraints: '1 ≤ |S| ≤ 10^5',
  solve: (s) => { const st = []; for (const ch of lines(s)[0].trim()) { if (st.length && st[st.length - 1] === ch) st.pop(); else st.push(ch); } return st.length ? st.join('') : 'EMPTY'; },
  samples: ['abbaca', 'aabb'], expect: ['ca', 'EMPTY'],
  sampleExplanation: 'Removing "bb" leaves "aaca". Removing "aa" then leaves "ca", which has no equal neighbours.',
  hidden: ['a', 'azxxzy', 'abccbaab', 'abcdef'],
  explanation: 'Use the result as a stack: push each character unless it equals the top, in which case pop instead.', time: 'O(n)', space: 'O(n)',
});

// ================================================================ QUEUES
problem({
  slug: 'queue-operations', title: 'Queue Operations', difficulty: 'easy', topic: 'Queues',
  statement: 'Simulate a FIFO queue with Q operations: "ENQUEUE x", "DEQUEUE" (print the removed value), "FRONT" (print the front value) and "SIZE" (print the size). For DEQUEUE or FRONT on an empty queue print EMPTY.',
  input: 'First line: Q. Next Q lines: one operation each.', output: 'One line for every DEQUEUE, FRONT or SIZE operation.', constraints: '1 ≤ Q ≤ 10^5',
  solve: (s) => { const L = lines(s).map((l) => l.trim()).filter(Boolean); const q = Number(L[0]); const d = []; let h = 0; const out = []; for (let i = 1; i <= q; i++) { const [op, x] = L[i].split(/\s+/); if (op === 'ENQUEUE') d.push(Number(x)); else if (op === 'DEQUEUE') out.push(h < d.length ? d[h++] : 'EMPTY'); else if (op === 'FRONT') out.push(h < d.length ? d[h] : 'EMPTY'); else out.push(d.length - h); } return out.join('\n'); },
  samples: ['6\nENQUEUE 5\nENQUEUE 7\nFRONT\nDEQUEUE\nSIZE\nDEQUEUE'], expect: ['5\n5\n1\n7'],
  sampleExplanation: 'The front is 5. Dequeuing removes 5, leaving one element (7), and the next dequeue returns 7.',
  hidden: ['2\nDEQUEUE\nSIZE', '5\nENQUEUE 1\nENQUEUE 2\nDEQUEUE\nDEQUEUE\nFRONT', (() => { const r = rng(38); const ops = Array.from({ length: 3000 }, () => { const p = r(); return p < 0.5 ? `ENQUEUE ${Math.floor(r() * 1000)}` : p < 0.75 ? 'DEQUEUE' : p < 0.9 ? 'FRONT' : 'SIZE'; }); return `3000\n${ops.join('\n')}`; })()],
  explanation: 'Use a queue structure (circular buffer or a deque); every operation is O(1).', time: 'O(1) per operation', space: 'O(n)',
});

problem({
  slug: 'first-negative-in-window', title: 'First Negative Number in Every Window', difficulty: 'medium', topic: 'Queues',
  statement: 'For every contiguous window of size K, print the first negative number in that window, or 0 if the window has none.',
  input: 'First line: N and K. Second line: N integers.', output: 'N − K + 1 integers separated by spaces.', constraints: '1 ≤ K ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1], a = t.slice(2, 2 + n); const q = []; let h = 0; const out = []; for (let i = 0; i < n; i++) { if (a[i] < 0) q.push(i); if (i >= k - 1) { while (h < q.length && q[h] <= i - k) h++; out.push(h < q.length ? a[q[h]] : 0); } } return out.join(' '); },
  samples: ['8 3\n12 -1 -7 8 -15 30 16 28', '3 1\n1 -2 3'], expect: ['-1 -1 -7 -15 -15 0', '0 -2 0'],
  sampleExplanation: 'The windows are [12,-1,-7], [-1,-7,8], [-7,8,-15], [8,-15,30], [-15,30,16] and [30,16,28]. The last one has no negative number, so it prints 0.',
  hidden: ['1 1\n-5', '4 4\n1 2 3 -4', (() => `5000 50\n${ints(rng(39), 5000, -100, 100).join(' ')}`)()],
  explanation: 'Keep a queue of indices of negative numbers; drop indices that fall out of the window from the front; the front is the answer for each window.', time: 'O(n)', space: 'O(k)',
});

problem({
  slug: 'sliding-window-maximum', title: 'Sliding Window Maximum', difficulty: 'hard', topic: 'Queues',
  statement: 'For every contiguous window of size K print the maximum value in that window.',
  input: 'First line: N and K. Second line: N integers.', output: 'N − K + 1 integers separated by spaces.', constraints: '1 ≤ K ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const n = t[0], k = t[1], a = t.slice(2, 2 + n); const dq = []; let h = 0; const out = []; for (let i = 0; i < n; i++) { while (dq.length > h && a[dq[dq.length - 1]] <= a[i]) dq.pop(); dq.push(i); if (dq[h] <= i - k) h++; if (i >= k - 1) out.push(a[dq[h]]); } return out.join(' '); },
  samples: ['8 3\n1 3 -1 -3 5 3 6 7', '1 1\n4'], expect: ['3 3 5 5 6 7', '4'],
  sampleExplanation: 'The six windows of size 3 have maxima 3, 3, 5, 5, 6 and 7.',
  hidden: ['5 5\n1 2 3 4 5', '5 2\n5 4 3 2 1', (() => `6000 100\n${ints(rng(40), 6000, -10000, 10000).join(' ')}`)()],
  explanation: 'Monotonic deque of indices with decreasing values: pop smaller values from the back, drop the expired index from the front; the front is the window maximum.', time: 'O(n)', space: 'O(k)',
});

problem({
  slug: 'circular-petrol-tour', title: 'Circular Petrol Pump Tour', difficulty: 'medium', topic: 'Queues',
  statement: 'N petrol pumps are on a circle. Pump i gives gas[i] litres, and reaching the next pump costs cost[i] litres. Starting with an empty tank, print the smallest 0-based starting index from which you can travel once around the circle, or -1 if it is impossible.',
  input: 'First line: N. Second line: gas[0..N−1]. Third line: cost[0..N−1].', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, 0 ≤ gas[i], cost[i] ≤ 10^4',
  solve: (s) => { const t = nums(s); const n = t[0], g = t.slice(1, 1 + n), c = t.slice(1 + n, 1 + 2 * n); for (let st = 0; st < n; st++) { let tank = 0, ok = true; for (let j = 0; j < n; j++) { const k = (st + j) % n; tank += g[k] - c[k]; if (tank < 0) { ok = false; break; } } if (ok) return String(st); } return '-1'; },
  samples: ['5\n1 2 3 4 5\n3 4 5 1 2', '3\n2 3 4\n3 4 3'], expect: ['3', '-1'],
  sampleExplanation: 'Starting at pump 3 the tank never goes negative: 4−1, then +5−2, then +1−3, and so on. In the second case the total gas (9) is less than the total cost (10).',
  hidden: ['1\n5\n5', '1\n4\n5', '4\n0 0 0 5\n1 1 1 2', (() => { const r = rng(41); const g = ints(r, 1500, 0, 100), c = ints(r, 1500, 0, 100); return `1500\n${g.join(' ')}\n${c.join(' ')}`; })(), (() => { const r = rng(42); const g = ints(r, 1500, 40, 100), c = ints(r, 1500, 0, 100); return `1500\n${g.join(' ')}\n${c.join(' ')}`; })()],
  explanation: 'If total gas < total cost the answer is -1. Otherwise scan once keeping the current tank; whenever it drops below zero, the next index becomes the candidate start. That greedy candidate is the smallest valid start.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'rotting-oranges', title: 'Rotting Oranges', difficulty: 'hard', topic: 'Queues',
  statement: 'In an R × C grid, 0 is empty, 1 is a fresh orange and 2 is a rotten orange. Every minute each rotten orange rots its fresh neighbours (up, down, left, right). Print the minimum number of minutes until no fresh orange remains, or -1 if that is impossible.',
  input: 'First line: R and C. Next R lines: C digits without spaces.', output: 'A single integer.', constraints: '1 ≤ R, C ≤ 500',
  solve: (s) => {
    const L = lines(s).filter((l) => l.trim()); const [R, C] = nums(L[0]); const g = L.slice(1, 1 + R).map((r) => r.trim().split('').map(Number));
    let q = [], fresh = 0; for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { if (g[i][j] === 2) q.push([i, j]); else if (g[i][j] === 1) fresh++; }
    let mins = 0; while (q.length && fresh) { const nq = []; for (const [x, y] of q) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < R && b < C && g[a][b] === 1) { g[a][b] = 2; fresh--; nq.push([a, b]); } } q = nq; mins++; }
    return String(fresh ? -1 : mins);
  },
  samples: ['3 3\n211\n110\n011', '3 3\n211\n011\n101', '1 1\n0'], expect: ['4', '-1', '0'],
  sampleExplanation: 'In the first grid the rot spreads diagonally across the grid in 4 minutes. In the second the bottom-left orange has no rotten neighbour path. The third grid has no fresh oranges, so the answer is 0.',
  hidden: ['1 2\n21', '2 2\n11\n11', '1 5\n21112', (() => { const r = rng(43); const rows = Array.from({ length: 80 }, () => Array.from({ length: 80 }, () => { const p = r(); return p < 0.1 ? '0' : p < 0.98 ? '1' : '2'; }).join('')); return `80 80\n${rows.join('\n')}`; })()],
  explanation: 'Multi-source BFS: put every rotten orange in the queue at minute 0 and process level by level; the number of levels needed to reach all fresh oranges is the answer.', time: 'O(R·C)', space: 'O(R·C)',
});

problem({
  slug: 'josephus-problem', title: 'Josephus Problem', difficulty: 'medium', topic: 'Queues',
  statement: 'N people stand in a circle numbered 1..N. Starting from person 1, count K people clockwise; the K-th person leaves the circle and counting restarts from the next person. Print the number of the last remaining person.',
  input: 'A single line: N and K.', output: 'A single integer.', constraints: '1 ≤ N, K ≤ 10^5',
  solve: (s) => { const [n, k] = nums(s); let r = 0; for (let i = 2; i <= n; i++) r = (r + k) % i; return String(r + 1); },
  samples: ['5 2', '7 3'], expect: ['3', '4'],
  sampleExplanation: 'For N = 5 and K = 2, people leave in the order 2, 4, 1, 5, so person 3 survives. For N = 7 and K = 3 the order is 3, 6, 2, 7, 5, 1, so person 4 survives.',
  hidden: ['1 1', '1 5', '6 1', '100000 2', '54321 777'],
  explanation: 'Simulate with a queue (rotate K−1 people to the back, remove the next) in O(N·K), or use the recurrence J(1)=0, J(i) = (J(i−1) + K) mod i for O(N).', time: 'O(n)', space: 'O(1)',
});
