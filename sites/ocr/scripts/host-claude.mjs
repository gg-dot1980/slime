import {claudeOrder} from './ocr-release-times.mjs';

export function hostClaude(source, {sortMenu = true} = {}) {
  const menu = source.match(/<select id="strategy">([\s\S]*?)<\/select>/)?.[1] ?? '';
  const versions = Array.from(menu.matchAll(/<option value="claude-(\d+)"/g), option => Number(option[1]));
  const defaultStrategy = menu.match(/<option value="([\w-]+)" selected>/)?.[1];
  if (!versions.length || !defaultStrategy) throw new Error('Missing Claude strategies or default selection');

  if (sortMenu) {
    const options = [...menu.matchAll(/<option value="([^"]+)"[^>]*>[^<]*<\/option>/g)];
    if (options.map(option => option[0]).join('') !== menu.replace(/>\s+</g, '><').trim()) {
      throw new Error('Unexpected Claude strategy menu markup');
    }
    options.sort((a, b) => claudeOrder(a[1], b[1]));
    source = source.replace(menu, () => options.map(option => option[0]).join(''));
  }

  const title = `OCR Claude · claude-${Math.max(...versions)} 實驗版`;
  const labels = [
    ['<title>OCR Claude 靜態測試</title>', `<title>${title}</title>`],
    ['OCR Claude 靜態測試頁｜預設 grow-6；claude-1／claude-2 實驗可選', `${title}｜預設 ${defaultStrategy}`]
  ];
  for (const [upstream, hosted] of labels) {
    if (source.split(upstream).length !== 2) throw new Error('Claude hosting label source mismatch');
    source = source.replace(upstream, hosted);
  }
  return source;
}
