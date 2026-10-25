import type { NoteKeyword, QuizQuestion, VideoResource } from "@/db/schema";

/* -------------------------------------------------------------------------- */
/*  Text utilities                                                            */
/* -------------------------------------------------------------------------- */

const STOPWORDS = new Set(
  `a about above after again against all also am an and any are aren't as at be because been before being below between both but by can cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have haven't having he her here hers herself him himself his how i if in into is isn't it its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't she should shouldn't so some such than that the their theirs them themselves then there these they this those through to too under until up very was wasn't we were weren't what when where which while who whom why with won't would wouldn't you your yours yourself yourselves it's they're we're i'm you're that's there's will shall may might must often use used using many different one two three within without upon another much several however therefore thus etc example examples given note also first second third new like just really quite even still able around among across per via due able`.split(
    /\s+/,
  ),
);

const SENTENCE_MIN = 35;
const SENTENCE_MAX = 340;

export function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").trim();
  if (!cleaned) return [];
  const blocks = cleaned.split(/\n{2,}/g);
  const out: string[] = [];
  for (const block of blocks) {
    const pieces = block
      .replace(/\n/g, " ")
      .split(/(?<=[.!?;:])\s+(?=["'(]?[A-Z0-9])/g)
      .map((s) => s.trim().replace(/^[-•*\d.)\s]+/, "").trim())
      .filter(Boolean);
    for (const piece of pieces) {
      if (piece.length >= SENTENCE_MIN && piece.length <= SENTENCE_MAX) out.push(piece);
    }
  }
  return out.length ? out : [cleaned.slice(0, SENTENCE_MAX)];
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function stem(word: string): string {
  return word
    .replace(/(ational|ization|iveness|fulness|ousness)$/, "ate")
    .replace(/(ements|ement|ances|ence|able|ible|ments|ment)$/, "")
    .replace(/(ing|edly|ed|ly|ies|es|s)$/, (m) => (word.length - m.length > 3 ? "" : m));
}

function titleCase(value: string): string {
  return value
    .split(" ")
    .map((w) => (w.length > 2 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

/* -------------------------------------------------------------------------- */
/*  Keyword & topic extraction                                                */
/* -------------------------------------------------------------------------- */

export function extractKeywords(text: string, limit = 12): NoteKeyword[] {
  const sentences = splitSentences(text);
  const counts = new Map<string, number>();
  const display = new Map<string, string>();

  const bump = (term: string, label: string, weight: number) => {
    counts.set(term, (counts.get(term) ?? 0) + weight);
    if (!display.has(term)) display.set(term, label);
  };

  for (const sentence of sentences) {
    const words = tokenize(sentence);
    const seen = new Set<string>();
    words.forEach((word, index) => {
      const key = stem(word);
      if (seen.has(key)) return;
      seen.add(key);
      const weight = 1 + Math.max(0, 1 - index / words.length) * 0.6;
      bump(key, word, weight);
    });
    for (let i = 0; i < words.length - 1; i += 1) {
      const bigram = `${words[i]} ${words[i + 1]}`;
      const key = `#:${bigram}`;
      if (!STOPWORDS.has(words[i]) && !STOPWORDS.has(words[i + 1])) {
        bump(key, bigram, 1.8);
      }
    }
  }

  return [...counts.entries()]
    .map(([term, count]) => ({ term: display.get(term) ?? term, count: Math.round(count * 10) / 10 }))
    .filter((entry) => entry.count > 1.5)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function extractTopics(text: string, limit = 6): string[] {
  const proper = new Map<string, number>();
  const matches = text.match(/\b([A-Z][a-zA-Z]{2,}(?:\s+(?:of|for|and|in|the)?\s*[A-Z][a-zA-Z]{2,}){0,2})\b/g) ?? [];
  for (const raw of matches) {
    const phrase = raw.trim();
    if (phrase.length < 4 || STOPWORDS.has(phrase.toLowerCase())) continue;
    proper.set(phrase, (proper.get(phrase) ?? 0) + 1);
  }
  const top = [...proper.entries()]
    .filter(([, count]) => count >= 1)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([phrase]) => phrase);

  const keywords = extractKeywords(text, limit).map((k) => titleCase(k.term));
  const merged: string[] = [];
  for (const candidate of [...top, ...keywords]) {
    const lower = candidate.toLowerCase();
    if (merged.some((m) => m.toLowerCase().includes(lower) || lower.includes(m.toLowerCase()))) continue;
    merged.push(candidate);
    if (merged.length >= limit) break;
  }
  return merged;
}

/* -------------------------------------------------------------------------- */
/*  Summarisation (extractive, frequency + position weighted)                 */
/* -------------------------------------------------------------------------- */

export type NoteSummary = {
  summary: string;
  keyPoints: string[];
  keywords: NoteKeyword[];
  topics: string[];
  wordCount: number;
  readingMinutes: number;
  sentenceCount: number;
  densityScore: number;
};

export function summarizeNote(text: string, maxPoints = 6): NoteSummary {
  const sentences = splitSentences(text);
  const words = text.trim().split(/\s+/).filter(Boolean);
  const keywords = extractKeywords(text, 12);
  const weight = new Map(keywords.map((k) => [stem(k.term.split(" ")[0]), k.count]));

  const scored = sentences.map((sentence, index) => {
    const tokens = tokenize(sentence);
    let score = 0;
    for (const token of tokens) {
      const value = weight.get(stem(token));
      if (value) score += 1 + Math.log1p(value);
    }
    const positionBonus = index === 0 ? 1.9 : index < 3 ? 0.9 : 0;
    const lengthPenalty = tokens.length < 6 ? 0.5 : tokens.length > 55 ? 0.35 : 0;
    const normalizer = Math.max(3, Math.sqrt(tokens.length));
    return { sentence, index, score: (score / normalizer) + positionBonus - lengthPenalty };
  });

  const ranked = [...scored].sort((a, b) => b.score - a.score).slice(0, maxPoints);
  const chosen = ranked.sort((a, b) => a.index - b.index);
  const keyPoints = chosen.map((item) => condense(item.sentence));
  const summary =
    keyPoints.slice(0, 3).join(" ") ||
    (words.length ? `${words.slice(0, 40).join(" ")}…` : "Not enough content to summarise yet.");

  const density = keywords.length ? Math.min(100, Math.round((keywords[0].count / Math.max(1, sentences.length)) * 55)) : 0;

  return {
    summary,
    keyPoints,
    keywords,
    topics: extractTopics(text, 6),
    wordCount: words.length,
    readingMinutes: Math.max(1, Math.round(words.length / 220)),
    sentenceCount: sentences.length,
    densityScore: density,
  };
}

function condense(sentence: string, max = 190): string {
  const trimmed = sentence.trim().replace(/\s+/g, " ");
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).replace(/[,;:\s]\S*$/, "")}…`;
}

/* -------------------------------------------------------------------------- */
/*  Deterministic RNG so regenerated quizzes stay stable per note             */
/* -------------------------------------------------------------------------- */

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

let questionSeq = 0;
function nextId(): string {
  questionSeq += 1;
  return `q${questionSeq.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/* -------------------------------------------------------------------------- */
/*  Question synthesis                                                        */
/* -------------------------------------------------------------------------- */

type Draft = Omit<QuizQuestion, "id" | "points">;

const DEFINITION_RE =
  /^(?:The |An |A )?([A-Z][A-Za-z0-9\-]*(?:\s+[a-zA-Z0-9\-]+){0,3}?)\s+(?:is|are|refers to|means|is defined as|can be defined as|describes|involves|consists of)\s+(.{25,240}?)[.;]?$/;

function buildDefinitionDrafts(sentences: string[], rand: () => number): Draft[] {
  const defs: { term: string; body: string }[] = [];
  for (const sentence of sentences) {
    const match = sentence.match(DEFINITION_RE);
    if (!match) continue;
    const term = match[1].trim();
    const raw = match[2].trim();
    const body = raw.charAt(0).toUpperCase() + raw.slice(1);
    if (term.split(" ").length > 4) continue;
    if (STOPWORDS.has(term.toLowerCase())) continue;
    defs.push({ term, body: condense(body, 150) });
  }
  return shuffle(defs, rand)
    .slice(0, 5)
    .map((def) => {
      const distractors = shuffle(
        defs.filter((d) => d.term !== def.term).map((d) => d.body),
        rand,
      ).slice(0, 3);
      while (distractors.length < 3) {
        const pool = [
          `A process that only applies in laboratory conditions and never to real systems`,
          `An unrelated measurement with no bearing on ${def.term.toLowerCase()}`,
          `A deprecated technique replaced by modern tooling`,
          `A purely graphical convention with no analytical meaning`,
        ];
        distractors.push(pool[distractors.length]);
      }
      return {
        type: "mcq" as const,
        prompt: `Which statement best describes “${def.term}”?`,
        options: shuffle([def.body, ...distractors], rand),
        answer: def.body,
        explanation: `Your notes say: “${condense(defs.find((d) => d.term === def.term)!.body, 200)}”`,
        topic: def.term,
      };
    });
}

function buildClozeDrafts(sentences: string[], keywords: NoteKeyword[], rand: () => number): Draft[] {
  const terms = keywords.map((k) => k.term);
  const drafts: Draft[] = [];
  for (const sentence of shuffle(sentences, rand)) {
    if (drafts.length >= 6) break;
    if (sentence.length < 60 || sentence.length > 260) continue;
    const hit = terms.find((term) => {
      const index = sentence.toLowerCase().indexOf(term.toLowerCase());
      return index > 8 && index < sentence.length - term.length;
    });
    if (!hit) continue;
    const re = new RegExp(hit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const blanked = sentence.replace(re, "________");
    if (blanked === sentence) continue;
    const distractors = shuffle(
      terms.filter((t) => t.toLowerCase() !== hit.toLowerCase()),
      rand,
    ).slice(0, 3);
    while (distractors.length < 3) distractors.push(`None of these`);
    drafts.push({
      type: "mcq",
      prompt: `Complete the statement: “${condense(blanked, 230)}”`,
      options: shuffle([hit, ...distractors], rand),
      answer: hit,
      explanation: `The original note reads: “${condense(sentence, 200)}”`,
      topic: titleCase(hit),
    });
  }
  return drafts;
}

function buildNumericDrafts(sentences: string[], rand: () => number): Draft[] {
  const drafts: Draft[] = [];
  for (const sentence of shuffle(sentences, rand)) {
    if (drafts.length >= 2) break;
    const match = sentence.match(/\b(\d{1,4}(?:\.\d+)?)\s*(%|percent|hours|minutes|days|kg|ms|bits|bytes|degrees)?\b/);
    if (!match) continue;
    const value = Number(match[1]);
    if (!Number.isFinite(value)) continue;
    const unit = match[2] ?? "";
    const correct = `${match[1]}${unit ? ` ${unit}` : ""}`;
    const deltas = [0.4, 1.5, 2.25].map((d) => {
      const perturbed = Math.round(value * d * 100) / 100;
      return `${perturbed}${unit ? ` ${unit}` : ""}`;
    });
    drafts.push({
      type: "mcq",
      prompt: `According to your notes, which value appears in: “${condense(sentence, 200)}”?`,
      options: shuffle([correct, ...deltas], rand),
      answer: correct,
      explanation: `The note states the figure as ${correct}.`,
      topic: "Key figures",
    });
  }
  return drafts;
}

function buildTrueFalseDrafts(sentences: string[], keywords: NoteKeyword[], rand: () => number): Draft[] {
  const terms = keywords.map((k) => k.term);
  const drafts: Draft[] = [];
  for (const sentence of shuffle(sentences, rand)) {
    if (drafts.length >= 3) break;
    if (sentence.length < 60 || sentence.length > 220) continue;
    const swap = terms.find((t) => !sentence.toLowerCase().includes(t.toLowerCase()));
    if (rand() > 0.5 && swap) {
      const replaced = sentence.replace(/\b[a-z]{4,}\b/, swap);
      if (replaced === sentence) continue;
      drafts.push({
        type: "truefalse",
        prompt: `True or false: “${condense(replaced, 210)}”`,
        options: ["True", "False"],
        answer: "False",
        explanation: `The notes actually state: “${condense(sentence, 180)}”`,
        topic: titleCase(swap),
      });
    } else {
      drafts.push({
        type: "truefalse",
        prompt: `True or false: “${condense(sentence, 210)}”`,
        options: ["True", "False"],
        answer: "True",
        explanation: `This is a direct claim from your notes: “${condense(sentence, 180)}”`,
        topic: titleCase(terms[0] ?? "Concepts"),
      });
    }
  }
  return drafts;
}

function buildShortAnswerDrafts(sentences: string[], keywords: NoteKeyword[], rand: () => number): Draft[] {
  const terms = keywords.map((k) => k.term);
  return shuffle(sentences, rand)
    .filter((s) => s.length > 70 && s.length < 280)
    .slice(0, 3)
    .map((sentence) => {
      const focus = terms.find((t) => sentence.toLowerCase().includes(t.toLowerCase())) ?? terms[0] ?? "the main idea";
      return {
        type: "short" as const,
        prompt: `In two or three sentences, explain how “${focus}” fits into this material.`,
        options: [],
        answer: condense(sentence, 240),
        explanation: `A strong answer references: “${condense(sentence, 220)}”`,
        topic: titleCase(focus),
      };
    });
}

export type Difficulty = "quick" | "mixed" | "deep";

export function generateQuiz(
  title: string,
  content: string,
  options: { count?: number; difficulty?: Difficulty } = {},
): QuizQuestion[] {
  const count = Math.min(12, Math.max(3, options.count ?? 6));
  const difficulty = options.difficulty ?? "mixed";
  const sentences = splitSentences(content);
  const keywords = extractKeywords(content, 14);
  const rand = mulberry32(hashString(`${title}:${content.length}:${difficulty}`));

  const mix: Record<Difficulty, [number, number, number, number, number]> = {
    quick: [1, 3, 2, 1, 0],
    mixed: [2, 2, 2, 2, 1],
    deep: [3, 1, 1, 1, 3],
  };
  const [defs, cloze, tf, num, short] = mix[difficulty];

  const pool: Draft[] = [
    ...buildDefinitionDrafts(sentences, rand).slice(0, defs + 2),
    ...buildClozeDrafts(sentences, keywords, rand).slice(0, cloze + 2),
    ...buildTrueFalseDrafts(sentences, keywords, rand).slice(0, tf + 1),
    ...buildNumericDrafts(sentences, rand).slice(0, num),
    ...buildShortAnswerDrafts(sentences, keywords, rand).slice(0, short + 1),
  ];

  const seen = new Set<string>();
  const unique = pool.filter((draft) => {
    const key = draft.prompt.slice(0, 60).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const ordered: Draft[] = [];
  const buckets: Record<string, Draft[]> = { mcq: [], truefalse: [], short: [] };
  for (const draft of unique) buckets[draft.type].push(draft);
  const rotation = shuffle(["mcq", "mcq", "truefalse", "short"], rand);
  let cursor = 0;
  while (ordered.length < count && Object.values(buckets).some((b) => b.length)) {
    const type = rotation[cursor % rotation.length];
    cursor += 1;
    const bucket = buckets[type].length ? buckets[type] : Object.values(buckets).find((b) => b.length);
    if (!bucket) break;
    const draft = bucket.shift();
    if (draft) ordered.push(draft);
  }

  return ordered.map((draft) => ({
    ...draft,
    id: nextId(),
    points: draft.type === "short" ? 3 : draft.type === "mcq" ? 2 : 1,
  }));
}

/* -------------------------------------------------------------------------- */
/*  Grading                                                                   */
/* -------------------------------------------------------------------------- */

export function gradeAnswer(
  question: QuizQuestion,
  response: string,
): { correct: boolean; partial: number; feedback: string } {
  const given = (response ?? "").trim();
  if (!given) return { correct: false, partial: 0, feedback: "No answer submitted." };

  if (question.type !== "short") {
    const correct = given.toLowerCase() === question.answer.toLowerCase();
    return {
      correct,
      partial: correct ? 1 : 0,
      feedback: correct ? question.explanation : `Expected: ${question.answer}. ${question.explanation}`,
    };
  }

  const expected = new Set(tokenize(question.answer).map(stem));
  const actual = new Set(tokenize(given).map(stem));
  let hits = 0;
  expected.forEach((token) => {
    if (actual.has(token)) hits += 1;
  });
  const ratio = expected.size ? hits / expected.size : 0;
  const correct = ratio >= 0.5 && given.split(/\s+/).length >= 4;
  return {
    correct,
    partial: Math.min(1, Math.round(ratio * 100) / 100),
    feedback: correct
      ? `Nice — that lines up with your notes. ${question.explanation}`
      : `Coverage looks thin (${Math.round(ratio * 100)}% of key terms). Reference: ${question.answer}`,
  };
}

/* -------------------------------------------------------------------------- */
/*  YouTube lesson discovery                                                  */
/* -------------------------------------------------------------------------- */

type CuratedEntry = { keys: string[]; topic: string; title: string; channel: string; query: string };

const CURATED: CuratedEntry[] = [
  { keys: ["react", "hook", "usestate", "useeffect", "component", "jsx"], topic: "React", title: "React Hooks crash course — useState, useEffect & custom hooks", channel: "Fireship / freeCodeCamp", query: "React hooks full course useState useEffect custom hooks" },
  { keys: ["javascript", "closure", "promise", "async", "event loop"], topic: "JavaScript", title: "JavaScript deep dive: closures, promises & the event loop", channel: "freeCodeCamp", query: "JavaScript closures promises event loop deep dive" },
  { keys: ["typescript", "interface", "generic", "type"], topic: "TypeScript", title: "TypeScript generics & type system in one sitting", channel: "Matt Pocock", query: "TypeScript generics type system tutorial" },
  { keys: ["python", "numpy", "pandas", "list comprehension"], topic: "Python", title: "Python for absolute beginners — full course", channel: "freeCodeCamp", query: "Python full course for beginners" },
  { keys: ["sql", "query", "join", "index", "postgres", "database"], topic: "Databases & SQL", title: "SQL joins, indexes and query planning explained", channel: "Hussein Nasser", query: "SQL joins indexes query optimization tutorial" },
  { keys: ["normalization", "normal form", "1nf", "3nf", "functional dependency", "relational"], topic: "Database normalisation", title: "Database normalisation 1NF → 3NF with worked examples", channel: "Studytonight / Neso Academy", query: "database normalization 1NF 2NF 3NF example" },
  { keys: ["algorithm", "complexity", "big o", "recursion", "sorting", "graph", "dynamic programming"], topic: "Algorithms", title: "Algorithms & Big-O intuition — sorting, graphs, DP", channel: "MIT OCW 6.006", query: "introduction to algorithms big o notation MIT 6.006" },
  { keys: ["machine learning", "neural", "regression", "gradient", "classifier", "overfitting"], topic: "Machine learning", title: "Machine learning foundations: regression to neural nets", channel: "3Blue1Brown + StatQuest", query: "machine learning foundations regression neural network course" },
  { keys: ["derivative", "integral", "calculus", "limit", "chain rule"], topic: "Calculus", title: "Essence of calculus — derivatives visualised", channel: "3Blue1Brown", query: "3Blue1Brown essence of calculus derivatives chapter 1" },
  { keys: ["matrix", "linear algebra", "eigen", "vector space", "determinant"], topic: "Linear algebra", title: "Essence of linear algebra — vectors to eigenvectors", channel: "3Blue1Brown", query: "3Blue1Brown essence of linear algebra" },
  { keys: ["probability", "statistic", "distribution", "variance", "bayes", "hypothesis"], topic: "Statistics", title: "Probability & statistics intuition for exams", channel: "StatQuest", query: "probability and statistics full course distributions hypothesis testing" },
  { keys: ["newton", "momentum", "kinematic", "force", "mechanic", "energy"], topic: "Classical mechanics", title: "Mechanics: Newton's laws, momentum & energy", channel: "Khan Academy / MIT 8.01", query: "Newton laws of motion mechanics full lecture MIT 8.01" },
  { keys: ["cell", "mitosis", "dna", "enzyme", "protein", "biology", "organelle"], topic: "Cell biology", title: "Cell structure, DNA replication & mitosis walkthrough", channel: "Amoeba Sisters / CrashCourse", query: "cell biology DNA replication mitosis crash course" },
  { keys: ["organic", "alkane", "reaction mechanism", "molecule", "bond"], topic: "Organic chemistry", title: "Organic chemistry reaction mechanisms made simple", channel: "The Organic Chemistry Tutor", query: "organic chemistry reaction mechanisms tutorial" },
  { keys: ["supply", "demand", "elasticity", "market", "inflation", "gdp"], topic: "Economics", title: "Microeconomics: supply, demand & elasticity", channel: "CrashCourse Economics", query: "microeconomics supply demand elasticity crash course" },
  { keys: ["accounting", "balance sheet", "journal", "ledger", "depreciation"], topic: "Accounting", title: "Financial accounting: journal entries to balance sheet", channel: "AccountingStuff", query: "financial accounting journal entries balance sheet tutorial" },
  { keys: ["psychology", "cognitive", "behavior", "memory", "conditioning"], topic: "Psychology", title: "Psychology: memory, learning & conditioning", channel: "CrashCourse Psychology", query: "psychology memory learning conditioning crash course" },
  { keys: ["essay", "thesis", "citation", "argument", "writing"], topic: "Academic writing", title: "How to structure a first-class essay argument", channel: "Oxford academic writing", query: "how to write a university essay structure thesis statement" },
  { keys: ["operating system", "process", "thread", "deadlock", "scheduling", "paging"], topic: "Operating systems", title: "OS internals: processes, scheduling & deadlocks", channel: "Gate Smashers / Neso Academy", query: "operating system process scheduling deadlock full course" },
  { keys: ["network", "tcp", "osi", "routing", "protocol", "dns"], topic: "Computer networks", title: "Networking fundamentals: OSI, TCP/IP & DNS", channel: "Practical Networking", query: "computer networks OSI model TCP IP fundamentals" },
  { keys: ["git", "version control", "branch", "commit", "rebase"], topic: "Git", title: "Git & GitHub: branching, merging and rebasing", channel: "Traversy Media", query: "git and github tutorial branching merging rebase" },
  { keys: ["css", "flexbox", "grid", "tailwind", "responsive"], topic: "CSS layout", title: "Modern CSS layout: flexbox, grid & Tailwind", channel: "Kevin Powell / Fireship", query: "css grid flexbox tailwind layout tutorial" },
  { keys: ["marketing", "brand", "segmentation", "consumer"], topic: "Marketing", title: "Marketing fundamentals: segmentation to positioning", channel: "Marketing Study Lab", query: "marketing fundamentals segmentation targeting positioning" },
  { keys: ["thermodynamic", "entropy", "enthalpy", "heat"], topic: "Thermodynamics", title: "Thermodynamics: laws, entropy & enthalpy", channel: "MIT 5.60 / Khan Academy", query: "thermodynamics laws entropy enthalpy lecture" },
];

function searchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function recommendVideos(topics: string[], keywords: string[], limit = 6): VideoResource[] {
  const haystack = [...topics, ...keywords].map((t) => t.toLowerCase());
  const seen = new Set<string>();
  const results: VideoResource[] = [];

  for (const entry of CURATED) {
    if (results.length >= limit) break;
    const matched = entry.keys.some((key) =>
      haystack.some((term) => term.includes(key) || key.includes(term)),
    );
    if (!matched || seen.has(entry.topic)) continue;
    seen.add(entry.topic);
    results.push({
      title: entry.title,
      channel: entry.channel,
      topic: entry.topic,
      kind: "curated",
      url: searchUrl(entry.query),
    });
  }

  for (const topic of topics) {
    if (results.length >= limit + 2) break;
    const url = searchUrl(`${topic} full lesson lecture explained`);
    if (seen.has(url)) continue;
    seen.add(url);
    results.push({
      title: `${topic} — full lesson search`,
      channel: "YouTube",
      topic,
      kind: "search",
      url,
    });
  }

  if (!results.length) {
    results.push({
      title: "Study techniques that actually stick (active recall & spacing)",
      channel: "Ali Abdaal",
      topic: "Study skills",
      kind: "curated",
      url: searchUrl("active recall spaced repetition study technique"),
    });
  }

  return results.slice(0, limit + 2);
}
