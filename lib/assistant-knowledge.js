const STOP_WORDS = new Set([
  'about', 'also', 'and', 'are', 'can', 'could', 'did', 'does', 'for', 'from', 'have',
  'how', 'into', 'is', 'it', 'me', 'more', 'my', 'of', 'on', 'our', 'please', 'tell',
  'that', 'the', 'their', 'them', 'there', 'these', 'they', 'this', 'to', 'us', 'was',
  'what', 'when', 'where', 'which', 'who', 'why', 'with', 'would', 'you', 'your'
]);

export function getKnowledgeSearchQuery(question) {
  const words = String(question ?? '')
    .toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];
  return [...new Set(words.filter((word) => word.length > 2 && !STOP_WORDS.has(word)))]
    .slice(0, 8)
    .join(' ');
}

const getExcerpt = (content, terms) => {
  const sentences = String(content ?? '')
    .split(/\r?\n+/)
    .flatMap((line) => line.match(/[^.!?]+[.!?]?/g) || [line])
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const ranked = sentences
    .map((sentence, index) => ({
      sentence,
      index,
      score: terms.reduce((score, term) => score + (matchesTerm(sentence, term) ? 1 : 0), 0)
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const best = ranked[0]?.score ? ranked[0] : null;
  const excerpt = best
    ? [best.sentence, sentences[best.index + 1]].filter(Boolean).join(' ')
    : String(content ?? '');
  if (excerpt.length <= 720) return excerpt;
  const cut = excerpt.slice(0, 717).lastIndexOf(' ');
  return `${excerpt.slice(0, cut > 500 ? cut : 717).trimEnd()}...`;
};

const matchesTerm = (text, term) => {
  const value = text.toLocaleLowerCase();
  const variants = [term, term.replace(/s$/, ''), term.replace(/ies$/, 'y')];
  return variants.some((variant) => variant.length > 2 && value.includes(variant));
};

export function buildKnowledgeAnswer(question, rows, includeSource = true) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const query = getKnowledgeSearchQuery(question);
  const terms = query.split(' ').filter(Boolean);
  if (!terms.length) return null;
  const minimumMatches = Math.min(2, terms.length);
  const best = rows.find((row) => {
    const searchableText = `${row.title} ${row.content}`.toLocaleLowerCase();
    return terms.filter((term) => matchesTerm(searchableText, term)).length >= minimumMatches;
  });
  if (!best) return null;
  const excerpt = getExcerpt(best.content, terms);
  return includeSource ? `From the approved note "${best.title}": ${excerpt}` : excerpt;
}
