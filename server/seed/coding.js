// PrepAI seed coding problems. All I/O is via stdin/stdout.
// Expected outputs are computed from the JavaScript reference solutions (`solve`) so test data is
// guaranteed consistent. Hidden tests are never sent to the browser.

// deterministic pseudo-random generator for reproducible hidden tests
export function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
export const ints = (r, n, lo, hi) => Array.from({ length: n }, () => lo + Math.floor(r() * (hi - lo + 1)));

const STARTERS = {
  python: '# Read input from stdin and print the answer\nimport sys\n\ndef main():\n    data = sys.stdin.read().split()\n    # TODO: solve\n\nmain()\n',
  javascript: "// Read input from stdin and print the answer\nconst data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n// TODO: solve\n",
  java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // TODO: solve\n    }\n}\n',
  c: '#include <stdio.h>\n\nint main() {\n    // TODO: solve\n    return 0;\n}\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // TODO: solve\n    return 0;\n}\n',
};
const LINE_STARTERS = {
  ...STARTERS,
  python: '# Read input from stdin and print the answer\nimport sys\n\ndef main():\n    s = sys.stdin.readline().rstrip("\\n")\n    # TODO: solve\n\nmain()\n',
  javascript: "// Read input from stdin and print the answer\nconst s = require('fs').readFileSync(0, 'utf8').split('\\n')[0].replace(/\\r$/, '');\n// TODO: solve\n",
};

const P = [];
export function problem(def) {
  const tests = (list) => list.map((input) => ({ input, output: def.solve(input) }));
  P.push({
    slug: def.slug, title: def.title, difficulty: def.difficulty, topic: def.topic,
    statement: def.statement, input_format: def.input, output_format: def.output, constraints: def.constraints,
    sample_tests: tests(def.samples), hidden_tests: tests(def.hidden),
    starter_code: def.lineInput ? LINE_STARTERS : STARTERS,
    solution_explanation: def.explanation, expected_time: def.time, expected_space: def.space,
    time_limit_ms: def.timeLimit || 2000,
    sample_explanation: def.sampleExplanation || null,
    // hand-computed sample answers, checked against `solve` by the test suite (catches statement/solution mismatches)
    expect: def.expect || null,
  });
}
export const lines = (s) => s.replace(/\r/g, '').split('\n');
export const nums = (s) => s.trim().split(/\s+/).map(Number);

problem({
  slug: 'sum-of-array', title: 'Sum of Array', difficulty: 'easy', topic: 'Arrays',
  statement: 'Given an array of N integers, print the sum of all its elements.',
  input: 'First line: N. Second line: N space-separated integers.', output: 'A single integer — the sum.',
  constraints: '1 ≤ N ≤ 10^5, −10^9 ≤ a[i] ≤ 10^9 (use 64-bit integers).',
  solve: (s) => { const [n, ...a] = nums(s); return String(a.slice(0, n).reduce((x, y) => x + BigInt(y), 0n)); },
  samples: ['5\n1 2 3 4 5', '3\n-1 0 1'],
  hidden: ['1\n7', '4\n1000000000 1000000000 1000000000 1000000000', (() => { const r = rng(1); const a = ints(r, 1000, -1e6, 1e6); return `1000\n${a.join(' ')}`; })()],
  explanation: 'Traverse once and accumulate. Use a 64-bit type (long / long long) because the sum can exceed 2^31.',
  time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'reverse-string', title: 'Reverse a String', difficulty: 'easy', topic: 'Strings', lineInput: true,
  statement: 'Given a string S (may contain spaces), print it reversed.',
  input: 'A single line containing S.', output: 'The reversed string.', constraints: '1 ≤ |S| ≤ 10^5',
  solve: (s) => lines(s)[0].split('').reverse().join(''),
  samples: ['hello', 'Prep AI'],
  hidden: ['a', 'racecar', 'Data Structures 101', 'x'.repeat(50) + 'y'],
  explanation: 'Swap characters from both ends moving inward, or build a new string from the end.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'palindrome-check', title: 'Palindrome Check', difficulty: 'easy', topic: 'Strings', lineInput: true,
  statement: 'Given a word S consisting of lowercase letters, print YES if it is a palindrome, otherwise NO.',
  input: 'A single line containing S.', output: 'YES or NO.', constraints: '1 ≤ |S| ≤ 10^5',
  solve: (s) => { const w = lines(s)[0].trim(); return w === w.split('').reverse().join('') ? 'YES' : 'NO'; },
  samples: ['madam', 'placement'],
  hidden: ['a', 'ab', 'abba', 'abcdcba', 'abcdba'],
  explanation: 'Compare s[i] with s[n−1−i] for i < n/2 using two pointers.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'count-vowels', title: 'Count Vowels', difficulty: 'easy', topic: 'Strings', lineInput: true,
  statement: 'Given a line of text, print the number of vowels (a, e, i, o, u — case-insensitive).',
  input: 'A single line of text.', output: 'A single integer.', constraints: '1 ≤ length ≤ 10^5',
  solve: (s) => String((lines(s)[0].match(/[aeiou]/gi) || []).length),
  samples: ['Hello World', 'PrepAI'],
  hidden: ['xyz', 'AEIOU aeiou', 'Campus Placement Preparation'],
  explanation: 'Scan each character and check membership in the vowel set (convert to lower case first).', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'second-largest', title: 'Second Largest Element', difficulty: 'medium', topic: 'Arrays',
  statement: 'Given N integers, print the second largest DISTINCT value. If it does not exist, print -1.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^9',
  solve: (s) => { const [n, ...a] = nums(s); const u = [...new Set(a.slice(0, n))].sort((x, y) => y - x); return String(u.length > 1 ? u[1] : -1); },
  samples: ['5\n3 5 1 5 2', '3\n7 7 7'],
  hidden: ['1\n4', '2\n-5 -2', '6\n10 9 8 10 9 1', (() => { const r = rng(2); const a = ints(r, 500, -1e9, 1e9); return `500\n${a.join(' ')}`; })()],
  explanation: 'Track the largest and second largest in one pass, skipping values equal to the largest. Sorting works too but costs O(n log n).',
  time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'two-sum', title: 'Two Sum', difficulty: 'medium', topic: 'Hashing',
  statement: 'Given N integers and a target T, find indices i < j (0-based) such that a[i] + a[j] = T. Exactly one valid pair exists. Print i and j separated by a space.',
  input: 'First line: N and T. Second line: N integers.', output: 'Two integers i j.', constraints: '2 ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const n = t[0], T = t[1], a = t.slice(2, 2 + n); const m = new Map(); for (let j = 0; j < n; j++) { if (m.has(T - a[j])) return `${m.get(T - a[j])} ${j}`; if (!m.has(a[j])) m.set(a[j], j); } return '-1 -1'; },
  samples: ['4 9\n2 7 11 15', '3 6\n3 2 4'],
  hidden: ['2 0\n-3 3', '5 10\n1 2 3 4 6', (() => { const n = 2000; const a = Array.from({ length: n }, (_, i) => i * 2 + 1); a[1500] = 100000; a[1700] = 99999; return `${n} 199999\n${a.join(' ')}`; })()],
  explanation: 'Store each value\'s index in a hash map; for every a[j] check whether T − a[j] was seen earlier.', time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'valid-parentheses', title: 'Valid Parentheses', difficulty: 'medium', topic: 'Stacks', lineInput: true,
  statement: 'Given a string of brackets ()[]{} print YES if every bracket is closed by the same type in the correct order, otherwise NO.',
  input: 'A single line containing the bracket string.', output: 'YES or NO.', constraints: '1 ≤ |S| ≤ 10^5',
  solve: (s) => { const w = lines(s)[0].trim(); const st = []; const pair = { ')': '(', ']': '[', '}': '{' }; for (const ch of w) { if ('([{'.includes(ch)) st.push(ch); else if (st.pop() !== pair[ch]) return 'NO'; } return st.length ? 'NO' : 'YES'; },
  samples: ['()[]{}', '(]'],
  hidden: ['(', '{[()()]}', '([)]', ']', '(((())))'.repeat(100)],
  explanation: 'Push opening brackets on a stack; on a closing bracket the top must be its matching opener. The stack must be empty at the end.',
  time: 'O(n)', space: 'O(n)',
});

problem({
  slug: 'max-subarray-sum', title: 'Maximum Subarray Sum', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'Given N integers, print the largest sum of a non-empty contiguous subarray.',
  input: 'First line: N. Second line: N integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5, |a[i]| ≤ 10^4',
  solve: (s) => { const [n, ...a] = nums(s); let best = -Infinity, cur = 0; for (const x of a.slice(0, n)) { cur = Math.max(x, cur + x); best = Math.max(best, cur); } return String(best); },
  samples: ['9\n-2 1 -3 4 -1 2 1 -5 4', '1\n-7'],
  hidden: ['3\n-3 -1 -2', '5\n1 2 3 4 5', (() => { const r = rng(3); const a = ints(r, 3000, -10000, 10000); return `3000\n${a.join(' ')}`; })()],
  explanation: "Kadane's algorithm: the best subarray ending at i is max(a[i], best ending at i−1 + a[i]).", time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'binary-search', title: 'Binary Search', difficulty: 'easy', topic: 'Searching',
  statement: 'Given a sorted array of N distinct integers and a value X, print the 0-based index of X, or -1 if absent.',
  input: 'First line: N and X. Second line: N sorted integers.', output: 'A single integer.', constraints: '1 ≤ N ≤ 10^5',
  solve: (s) => { const t = nums(s); const n = t[0], x = t[1]; return String(t.slice(2, 2 + n).indexOf(x)); },
  samples: ['5 7\n1 3 5 7 9', '4 2\n1 3 5 7'],
  hidden: ['1 5\n5', '1 4\n5', (() => { const a = Array.from({ length: 5000 }, (_, i) => i * 3); return `5000 8997\n${a.join(' ')}`; })(), (() => { const a = Array.from({ length: 5000 }, (_, i) => i * 3); return `5000 8998\n${a.join(' ')}`; })()],
  explanation: 'Compare X with the middle element and discard the half that cannot contain it.', time: 'O(log n)', space: 'O(1)',
});

problem({
  slug: 'nth-fibonacci', title: 'N-th Fibonacci (mod 1e9+7)', difficulty: 'medium', topic: 'Dynamic Programming',
  statement: 'Print F(N) modulo 1,000,000,007 where F(0) = 0, F(1) = 1 and F(n) = F(n−1) + F(n−2).',
  input: 'A single integer N.', output: 'F(N) mod 1000000007.', constraints: '0 ≤ N ≤ 10^6',
  solve: (s) => { const n = Number(s.trim()); let a = 0, b = 1; const M = 1000000007; for (let i = 0; i < n; i++) { const c = (a + b) % M; a = b; b = c; } return String(a); },
  samples: ['10', '1'],
  hidden: ['0', '2', '50', '1000000'],
  explanation: 'Iterate keeping only the last two values and take the modulus at each step. Naive recursion is exponential.', time: 'O(n)', space: 'O(1)',
});

problem({
  slug: 'number-of-islands', title: 'Number of Islands', difficulty: 'hard', topic: 'Graphs',
  statement: 'Given an R × C grid of 0s (water) and 1s (land), count the islands. An island is a group of 1s connected horizontally or vertically.',
  input: 'First line: R and C. Next R lines: C characters (0 or 1) without spaces.', output: 'A single integer.', constraints: '1 ≤ R, C ≤ 500',
  solve: (s) => {
    const L = lines(s).filter((l) => l.trim().length); const [R, Cc] = nums(L[0]); const g = L.slice(1, 1 + R).map((r) => r.trim().split(''));
    let cnt = 0;
    for (let i = 0; i < R; i++) for (let j = 0; j < Cc; j++) {
      if (g[i][j] !== '1') continue; cnt++; const st = [[i, j]]; g[i][j] = '0';
      while (st.length) { const [x, y] = st.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < R && ny < Cc && g[nx][ny] === '1') { g[nx][ny] = '0'; st.push([nx, ny]); } } }
    }
    return String(cnt);
  },
  samples: ['4 5\n11000\n11000\n00100\n00011', '3 3\n111\n010\n111'],
  hidden: ['1 1\n0', '1 1\n1', '3 4\n1010\n0101\n1010', (() => { const r = rng(4); const rows = Array.from({ length: 60 }, () => Array.from({ length: 60 }, () => (r() < 0.45 ? '1' : '0')).join('')); return `60 60\n${rows.join('\n')}`; })()],
  explanation: 'Scan the grid; each unvisited land cell starts a BFS/DFS flood fill that marks its whole island visited. Count how many fills you start.',
  time: 'O(R·C)', space: 'O(R·C)',
});

problem({
  slug: 'longest-unique-substring', title: 'Longest Substring Without Repeating Characters', difficulty: 'hard', topic: 'Sliding Window', lineInput: true,
  statement: 'Given a string S, print the length of the longest substring that contains no repeated characters.',
  input: 'A single line containing S (printable ASCII, no spaces).', output: 'A single integer.', constraints: '0 ≤ |S| ≤ 10^5',
  solve: (s) => { const w = lines(s)[0].trim(); const last = new Map(); let best = 0, lo = 0; for (let i = 0; i < w.length; i++) { if (last.has(w[i]) && last.get(w[i]) >= lo) lo = last.get(w[i]) + 1; last.set(w[i], i); best = Math.max(best, i - lo + 1); } return String(best); },
  samples: ['abcabcbb', 'bbbbb'],
  hidden: ['pwwkew', 'a', 'abcdefghijklmnopqrstuvwxyz', 'abba', 'dvdf'],
  explanation: 'Maintain a window [lo, i] with no repeats; when s[i] was seen inside the window, move lo just past its last position.',
  time: 'O(n)', space: 'O(min(n, alphabet))',
});

export const CODING_PROBLEMS = P;
