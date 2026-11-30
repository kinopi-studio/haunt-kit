/** The sentences of the findings. Every number in them is the line of a rule that was given. */

export function shadowedSentence(line: number, by: number, same: boolean): string {
  return same
    ? `Line ${line} adds nothing: line ${by} always applies and already says the same.`
    : `Line ${line} never takes effect: line ${by} is true whenever line ${line} is, and says the opposite.`;
}

export function contradictionSentence(line: number, other: number, lowerImpliesUpper: boolean, upperImpliesLower: boolean): string {
  const head = `Line ${line} contradicts line ${other}: `;
  if (lowerImpliesUpper && upperImpliesLower) return `${head}the two apply under the same trigger, and they say opposite things.`;
  return lowerImpliesUpper
    ? `${head}whenever line ${line} applies, line ${other} applies too, and they say opposite things.`
    : `${head}whenever line ${other} applies, line ${line} applies too, and they say opposite things.`;
}

export function repeatedSentence(line: number, other: number): string {
  return `Line ${line} repeats the trigger of line ${other}.`;
}
