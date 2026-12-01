/**
 * The composer's controls as tests reach them (parchment-everywhere PE4.3, PE4.4): the words of the sentence are ink words (a button that opens a
 * listbox), and the line is a caret in the margin of the page of the chosen prop. A field named `at` is the caret.
 */
export function words(root: HTMLElement) {
  const slots = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.hk-slot')];
  const word = (name: string): HTMLButtonElement => root.querySelector<HTMLButtonElement>(`.sc-composer [data-field="${name}"]`)!;
  return {
    /** The control of a field: the ink word, or, for `at`, an object that reads the chosen caret. */
    field(name: string): { value: string; disabled: boolean } {
      if (name === 'at') return { get value() { return slots().find((s) => s.classList.contains('hk-hot'))?.dataset.at ?? ''; }, disabled: false };
      return word(name);
    },
    /** Taps a word and then another word in the slip it opens; for `at`, taps the caret. */
    choose(name: string, value: string): void {
      if (name === 'at') {
        slots().find((s) => s.dataset.at === value)!.click();
        return;
      }
      const button = word(name);
      button.click();
      button.parentElement!.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!.click();
    },
    /** The choices of a field as [value, words]; for `at`, the carets as [0-based line, line number]. */
    options(name: string): string[][] {
      if (name === 'at') return slots().map((s) => [s.dataset.at!, String(Number(s.dataset.at) + 1)]);
      return [...word(name).parentElement!.querySelectorAll<HTMLElement>('[role="option"]')].map((o) => [o.dataset.value!, o.textContent!]);
    },
  };
}
