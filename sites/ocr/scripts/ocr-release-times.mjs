import {readFileSync} from 'node:fs';

export const releaseTimes = JSON.parse(readFileSync(new URL('../src/ocr-best-engines/release-times.json', import.meta.url)));
export const chronology = (a, b) => (releaseTimes[b]?.time || '').localeCompare(releaseTimes[a]?.time || '') ||
  (b === 'ocr2' ? 'ocr2-v5' : b).localeCompare(a === 'ocr2' ? 'ocr2-v5' : a, 'en', {numeric: true});

// Non-Claude comparison strategies retain their native order below the Claude releases.
export function claudeOrder(a, b) {
  const isClaude = id => id.startsWith('claude-');
  if (isClaude(a) && isClaude(b)) return chronology(a, b);
  return Number(isClaude(b)) - Number(isClaude(a));
}
