export interface TextRange {
  start: number;
  end: number;
}

export function findTabstops(text: string, offset = 0): TextRange[] {
  const ranges: TextRange[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const start = text.indexOf("___", cursor);
    if (start === -1) break;
    ranges.push({ start: offset + start, end: offset + start + 3 });
    cursor = start + 3;
  }
  return ranges;
}

export function nextTabstop(ranges: TextRange[], currentStart: number): TextRange | null {
  return ranges.find((range) => range.start > currentStart) ?? null;
}
