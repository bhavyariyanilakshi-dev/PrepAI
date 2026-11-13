// Lightweight NLP utilities used by the resume analyzer, interview evaluator, tutor retrieval and
// skill-gap detection. These are deterministic algorithms (tokenisation, TF-IDF, dictionary-based
// entity extraction) — NOT trained ML models.

export const STOPWORDS = new Set(
  ('a an and are as at be by for from has have he her his i in is it its of on or our she that the their them they this to was were will with you your we me my can could would should do does did not no so if then than too very just also into over about which who whom what when where why how all any both each few more most other some such only own same s t don now am been being having here there these those up down out off again further once under until while because between through during before after above below').split(' ')
);

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/c\+\+/g, 'cplusplus')
    .replace(/c#/g, 'csharp')
    .replace(/node\.js/g, 'nodejs')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

// Very small suffix-stripping stemmer (enough to match "algorithms"/"algorithm", "indexing"/"index").
export function stem(w) {
  if (w.length <= 4) return w;
  for (const suf of ['ational', 'ization', 'ations', 'ation', 'ingly', 'ments', 'ment', 'ness', 'ing', 'ies', 'ied', 'ed', 'es', 's']) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) {
      if (suf === 'ies' || suf === 'ied') return w.slice(0, -3) + 'y';
      return w.slice(0, -suf.length);
    }
  }
  return w;
}

function termFreq(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

/** Build a TF-IDF model over a corpus of documents (strings). */
export function buildTfIdf(docs) {
  const tokenDocs = docs.map(tokenize);
  const df = new Map();
  for (const toks of tokenDocs) for (const t of new Set(toks)) df.set(t, (df.get(t) || 0) + 1);
  const N = docs.length;
  const idf = (t) => Math.log((N + 1) / ((df.get(t) || 0) + 1)) + 1;
  const vec = (tokens) => {
    const tf = termFreq(tokens);
    const v = new Map();
    let norm = 0;
    for (const [t, c] of tf) {
      const w = (1 + Math.log(c)) * idf(t);
      v.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  };
  const vectors = tokenDocs.map(vec);
  return {
    vectors,
    vectorize: (text) => vec(tokenize(text)),
    query(text, k = 5) {
      const q = vec(tokenize(text));
      return vectors
        .map((v, i) => ({ index: i, score: cosine(q, v) }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, k);
    },
  };
}

export function cosine(a, b) {
  let dot = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const [t, w] of small) if (big.has(t)) dot += w * big.get(t);
  return dot;
}

/** Cosine similarity of two texts using a TF-IDF model fitted on just those two docs (+ optional background). */
export function textSimilarity(a, b, background = []) {
  const m = buildTfIdf([a, b, ...background]);
  return cosine(m.vectors[0], m.vectors[1]);
}

// ------------------------------------------------------------------ skills dictionaries
// canonical name -> aliases (lowercase, matched on word boundaries)
export const TECH_SKILLS = {
  Python: ['python'], Java: ['java'], C: ['c programming', 'c language', ' c,', '(c)'], 'C++': ['c++', 'cpp'], 'C#': ['c#', 'csharp'],
  JavaScript: ['javascript', 'js', 'es6'], TypeScript: ['typescript'], Go: ['golang'], Kotlin: ['kotlin'], Swift: ['swift'], R: ['r programming', 'r language'], PHP: ['php'], Ruby: ['ruby'], Rust: ['rust'], Scala: ['scala'],
  HTML: ['html', 'html5'], CSS: ['css', 'css3'], React: ['react', 'reactjs', 'react.js'], Angular: ['angular'], 'Vue.js': ['vue', 'vuejs', 'vue.js'], 'Next.js': ['next.js', 'nextjs'], 'Tailwind CSS': ['tailwind'], Bootstrap: ['bootstrap'], Redux: ['redux'],
  'Node.js': ['node.js', 'nodejs', 'node js'], Express: ['express', 'express.js', 'expressjs'], Django: ['django'], Flask: ['flask'], FastAPI: ['fastapi'], 'Spring Boot': ['spring boot', 'springboot', 'spring'], 'REST APIs': ['rest api', 'restful', 'rest apis', 'rest'], GraphQL: ['graphql'], '.NET': ['.net', 'asp.net', 'dotnet'],
  SQL: ['sql'], MySQL: ['mysql'], PostgreSQL: ['postgresql', 'postgres'], MongoDB: ['mongodb', 'mongo'], SQLite: ['sqlite'], Oracle: ['oracle'], Redis: ['redis'], Firebase: ['firebase'], DBMS: ['dbms', 'database management'],
  Git: ['git'], GitHub: ['github'], Docker: ['docker'], Kubernetes: ['kubernetes', 'k8s'], Jenkins: ['jenkins'], 'CI/CD': ['ci/cd', 'ci cd', 'continuous integration'], Linux: ['linux', 'unix', 'bash', 'shell scripting'],
  AWS: ['aws', 'amazon web services'], Azure: ['azure'], GCP: ['gcp', 'google cloud'], Terraform: ['terraform'],
  'Machine Learning': ['machine learning', 'ml'], 'Deep Learning': ['deep learning'], NLP: ['nlp', 'natural language processing'], 'Computer Vision': ['computer vision', 'opencv'], TensorFlow: ['tensorflow'], PyTorch: ['pytorch'], Keras: ['keras'], 'Scikit-learn': ['scikit-learn', 'sklearn', 'scikit learn'],
  Pandas: ['pandas'], NumPy: ['numpy'], Matplotlib: ['matplotlib', 'seaborn'], 'Data Analysis': ['data analysis', 'data analytics'], 'Data Visualization': ['data visualization', 'visualisation'], Statistics: ['statistics', 'statistical'], Excel: ['excel', 'ms excel'], 'Power BI': ['power bi', 'powerbi'], Tableau: ['tableau'], 'Generative AI': ['generative ai', 'genai', 'llm', 'langchain'],
  'Data Structures': ['data structures', 'dsa'], Algorithms: ['algorithms'], OOP: ['oop', 'object oriented', 'object-oriented'], 'Operating Systems': ['operating systems', 'operating system'], 'Computer Networks': ['computer networks', 'networking', 'tcp/ip'], 'System Design': ['system design'],
  Android: ['android'], Flutter: ['flutter'], 'React Native': ['react native'],
  'Selenium': ['selenium'], 'Manual Testing': ['manual testing', 'test cases'], JUnit: ['junit'], Jest: ['jest'], Postman: ['postman'],
  'Cyber Security': ['cyber security', 'cybersecurity', 'information security'], 'Penetration Testing': ['penetration testing', 'pentesting', 'ethical hacking'], Wireshark: ['wireshark'],
  Figma: ['figma'], 'Agile': ['agile', 'scrum'], JIRA: ['jira'], IoT: ['iot', 'internet of things', 'arduino', 'raspberry pi'], Blockchain: ['blockchain', 'solidity'],
};
export const SOFT_SKILLS = {
  Communication: ['communication', 'communicat'], Teamwork: ['teamwork', 'team player', 'collaborat'], Leadership: ['leadership', 'led a team', 'team lead', 'captain'],
  'Problem Solving': ['problem solving', 'problem-solving', 'analytical'], 'Time Management': ['time management', 'deadline'], Adaptability: ['adaptab', 'flexib', 'quick learner'],
  Creativity: ['creativ', 'innovat'], 'Critical Thinking': ['critical thinking'], 'Presentation': ['presentation', 'public speaking'], 'Attention to Detail': ['attention to detail', 'detail-oriented', 'detail oriented'],
  'Work Ethic': ['dedicated', 'hardworking', 'hard-working', 'self-motivated', 'self motivated'],
};

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export function extractSkills(text, dict = TECH_SKILLS) {
  const lower = ` ${String(text || '').toLowerCase().replace(/\s+/g, ' ')} `;
  const found = [];
  for (const [canon, aliases] of Object.entries(dict)) {
    const hit = aliases.some((alias) => {
      if (alias.startsWith(' ') || alias.startsWith('(')) return lower.includes(alias);
      const a = escapeRe(alias);
      // prefix aliases (e.g. "communicat") match word starts; others need word boundaries
      const re = alias.length <= 3 || /[^a-z]/.test(alias)
        ? new RegExp(`(^|[^a-z0-9+#.])${a}(?=$|[^a-z0-9+#])`, 'i')
        : new RegExp(`(^|[^a-z])${a}`, 'i');
      return re.test(lower);
    });
    if (hit) found.push(canon);
  }
  if (dict === TECH_SKILLS) {
    for (const [skill, implied] of Object.entries(IMPLIES)) {
      if (found.includes(skill)) for (const s of implied) if (!found.includes(s)) found.push(s);
    }
  }
  return found;
}

// Knowing a framework/tool implies its base skill (e.g. MySQL ⇒ SQL, React ⇒ JavaScript).
export const IMPLIES = {
  MySQL: ['SQL'], PostgreSQL: ['SQL'], SQLite: ['SQL'], Oracle: ['SQL'],
  React: ['JavaScript'], 'Node.js': ['JavaScript'], Express: ['JavaScript', 'Node.js'], 'Next.js': ['JavaScript', 'React'], Angular: ['JavaScript'], 'Vue.js': ['JavaScript'], TypeScript: ['JavaScript'], Redux: ['JavaScript'],
  Pandas: ['Python'], NumPy: ['Python'], Django: ['Python'], Flask: ['Python'], FastAPI: ['Python'], 'Spring Boot': ['Java'],
  TensorFlow: ['Machine Learning'], PyTorch: ['Machine Learning'], Keras: ['Deep Learning'], 'Scikit-learn': ['Machine Learning'], 'Deep Learning': ['Machine Learning'],
  Kubernetes: ['Docker'], GitHub: ['Git'],
};

export function normalizeSkill(s) {
  const l = String(s).trim().toLowerCase();
  for (const [canon, aliases] of Object.entries(TECH_SKILLS)) {
    if (canon.toLowerCase() === l || aliases.includes(l)) return canon;
  }
  for (const [canon, aliases] of Object.entries(SOFT_SKILLS)) {
    if (canon.toLowerCase() === l || aliases.includes(l)) return canon;
  }
  return String(s).trim();
}

// ------------------------------------------------------------------ resume parsing
const SECTION_PATTERNS = {
  summary: /^(summary|profile|objective|career objective|professional summary|about me)\b/i,
  education: /^(education|academic|academics|educational qualification|qualification)s?\b/i,
  experience: /^(experience|work experience|professional experience|internships?|employment|work history)\b/i,
  projects: /^(projects?|academic projects?|personal projects?|key projects?)\b/i,
  skills: /^(skills|technical skills|key skills|core competencies|skill set|technologies)\b/i,
  certifications: /^(certifications?|certificates?|courses|licenses)\b/i,
  achievements: /^(achievements?|awards?|honou?rs|accomplishments)\b/i,
  activities: /^(extra[- ]?curricular|activities|positions? of responsibility|volunteer)/i,
};

export const ACTION_VERBS = ['developed', 'built', 'designed', 'implemented', 'created', 'led', 'managed', 'optimized', 'optimised', 'improved', 'reduced', 'increased', 'automated', 'deployed', 'analyzed', 'analysed', 'engineered', 'architected', 'collaborated', 'achieved', 'launched', 'integrated', 'migrated', 'trained', 'tested', 'organized', 'organised', 'coordinated', 'researched', 'delivered', 'streamlined', 'mentored', 'won'];

export function parseResume(rawText) {
  const text = String(rawText || '').replace(/\r/g, '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const sections = {};
  let current = 'header';
  sections[current] = [];
  for (const line of lines) {
    const clean = line.replace(/[:\-–|•]+$/, '').trim();
    let matched = null;
    if (clean.length <= 40) {
      for (const [name, re] of Object.entries(SECTION_PATTERNS)) if (re.test(clean)) { matched = name; break; }
    }
    if (matched) { current = matched; sections[current] = sections[current] || []; continue; }
    sections[current].push(line);
  }

  const email = (text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [null])[0];
  const phone = (text.match(/(\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}/) || [null])[0];
  const linkedin = (text.match(/linkedin\.com\/[A-Za-z0-9_\-/]+/i) || [null])[0];
  const github = (text.match(/github\.com\/[A-Za-z0-9_\-]+/i) || [null])[0];

  const eduLines = (sections.education || []).length ? sections.education : lines.filter((l) => /(b\.?\s?tech|b\.?e\b|bachelor|m\.?tech|master|mca|bca|b\.?sc|m\.?sc|diploma|intermediate|12th|10th|ssc|hsc|cgpa|gpa|university|college)/i.test(l));
  const education = eduLines.slice(0, 8).map((l) => {
    const cg = l.match(/(cgpa|gpa)[:\s]*([0-9]+(\.[0-9]+)?)/i) || l.match(/([0-9]\.[0-9]{1,2})\s*\/\s*10/);
    const pct = l.match(/([0-9]{2}(\.[0-9]+)?)\s*%/);
    const yr = l.match(/(19|20)\d{2}/g);
    return { line: l, cgpa: cg ? Number(cg[2] || cg[1]) : null, percentage: pct ? Number(pct[1]) : null, years: yr || [] };
  });

  const toItems = (arr) => {
    const items = [];
    for (const l of arr || []) {
      const isBullet = /^[•\-*▪●◦]/.test(l);
      const cleaned = l.replace(/^[•\-*▪●◦]\s*/, '');
      if (!isBullet && cleaned.length < 90 && !/[.]$/.test(cleaned)) items.push({ title: cleaned, details: [] });
      else if (items.length) items[items.length - 1].details.push(cleaned);
      else items.push({ title: cleaned.slice(0, 80), details: [cleaned] });
    }
    return items.slice(0, 10);
  };

  const technicalSkills = extractSkills(text, TECH_SKILLS);
  const softSkills = extractSkills(text, SOFT_SKILLS);
  const words = text.split(/\s+/).filter(Boolean);
  const lowerWords = words.map((w) => w.toLowerCase().replace(/[^a-z]/g, ''));
  const actionVerbs = [...new Set(lowerWords.filter((w) => ACTION_VERBS.includes(w)))];
  const bulletLines = lines.filter((l) => /^[•\-*▪●◦]/.test(l));
  const quantified = lines.filter((l) => /\d+(\.\d+)?\s*(%|x\b|\+|k\b|users|students|ms\b|seconds|hours|lakh|crore)/i.test(l) || /\b(by|to)\s+\d+/.test(l));

  return {
    sectionsFound: Object.keys(sections).filter((k) => k !== 'header' && sections[k].length),
    sections,
    contact: { email, phone, linkedin, github, name: (sections.header || [])[0] || null },
    education,
    projects: toItems(sections.projects),
    experience: toItems(sections.experience),
    certifications: (sections.certifications || []).slice(0, 10),
    technicalSkills,
    softSkills,
    stats: {
      wordCount: words.length,
      bulletCount: bulletLines.length,
      actionVerbs,
      quantifiedCount: quantified.length,
      quantifiedExamples: quantified.slice(0, 3),
    },
  };
}
