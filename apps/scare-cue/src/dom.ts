/** Creates an element with a class and optional text. */
export function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** A line of words in which every figure (`4,008,562`, `80`, `24%`) is set in the monospace and the rest in the serif: mono is for numbers only. */
export function withFigures<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className: string, text: string): HTMLElementTagNameMap[K] {
  const element = el(doc, tag, className);
  let last = 0;
  for (const m of text.matchAll(/\d[\d,.]*\d%?|\d%?/g)) {
    element.append(doc.createTextNode(text.slice(last, m.index)), el(doc, 'span', 'num', m[0]));
    last = m.index + m[0].length;
  }
  element.append(doc.createTextNode(text.slice(last)));
  return element;
}
