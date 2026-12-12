import type { WordGroup } from '../storage';

/** The distinct words of the chosen categories; no choice (or no match) means all of them. */
export function getWords(categories: string[], wordGroups: WordGroup[]) {
  const chosen = wordGroups.filter(group => categories.includes(group.category));
  return [...new Set((chosen.length ? chosen : wordGroups).flatMap(group => group.words))];
}

/** Picks a word that hasn't been used, starting over once every word has been. */
export function drawWord(pool: string[], usedWords: string[]) {
  let available = pool.filter(word => !usedWords.includes(word));
  let used = usedWords;
  if (available.length === 0) {
    available = pool;
    used = [];
  }
  const word = available[Math.floor(Math.random() * available.length)];
  return { word, usedWords: [...used, word] };
}
