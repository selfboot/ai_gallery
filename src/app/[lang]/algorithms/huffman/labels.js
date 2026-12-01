import { symbolLabel } from "./huffman";

export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));

export function symbolName(symbol, t) {
  return ({ " ": t.space, "\n": t.newline, "\t": t.tab, "\r": t.return })[symbol] || symbolLabel(symbol);
}

export const bitCount = (n, t) => n === 1 ? t.oneBit : fill(t.bits, { n });
