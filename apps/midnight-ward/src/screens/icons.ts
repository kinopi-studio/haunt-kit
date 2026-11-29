/** Small inline icons for the tray. They are drawn here so that the game loads no image file. */
export const ICONS: Record<string, string> = {
  salt: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="19.5" rx="9.5" ry="2.8" fill="#6e6252"/><ellipse cx="12" cy="18.8" rx="8.4" ry="2.2" fill="#9a8c76"/><path d="M5 18.2c3.4-1 5.2-4.4 7-10 1.8 5.6 3.6 9 7 10-4.6 1.6-9.4 1.6-14 0z" fill="#f1ece0"/><path d="M12.6 8.8c1.2 4 2.6 7.4 6.4 9.4-2.6.8-4.6 1-6.6.9z" fill="#000" opacity=".13"/><circle cx="3.6" cy="20.4" r=".7" fill="#e9e4d8"/><circle cx="20.6" cy="20.6" r=".7" fill="#e9e4d8"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="3.6" rx="1.6" ry="2" fill="none" stroke="#9c7024" stroke-width="1.2"/><rect x="10.6" y="5.4" width="2.8" height="4" rx="1" fill="#6b4a2c"/><path d="M10 9.4c-3.6.6-3 5.6-5.2 9.2 4.4 1.6 9.9 1.6 14.4 0C17 15 17.6 10 14 9.4z" fill="#e8b85a"/><path d="M9.6 11c-.6 2 .4 5.2-.6 7.4" fill="none" stroke="#fff5d2" stroke-width="1.1" opacity=".55"/><path d="M5.2 17.8c4.2 1.4 9.4 1.4 13.6 0" fill="none" stroke="#9c7024" stroke-width="1"/><circle cx="12" cy="20.6" r="1.7" fill="#9c7024"/></svg>',
  candle: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="21" rx="8.2" ry="2.4" fill="#9c7024"/><ellipse cx="12" cy="20.2" rx="6.8" ry="1.8" fill="#e8b85a"/><circle cx="20.4" cy="19.4" r="2" fill="none" stroke="#9c7024" stroke-width="1.1"/><rect x="9" y="8.6" width="6" height="11.4" fill="#efe3c4"/><rect x="13.1" y="8.6" width="1.9" height="11.4" fill="#000" opacity=".12"/><ellipse cx="10.2" cy="13" rx=".7" ry="2" fill="#f8f0d8"/><path d="M12 1.6c2.4 3 2.6 5.2 0 7.2-2.6-2-2.4-4.2 0-7.2z" fill="#f2a541"/><path d="M12 4.6c.9 1.4.9 2.4 0 3.4-.9-1-.9-2 0-3.4z" fill="#fff2c8"/></svg>',
};

export const ITEM_LABEL: Record<string, string> = { salt: 'Salt', bell: 'Bell', candle: 'Candle' };

/** The mark pressed into the wax of the seal button: a bell. It carries no text, so the button's name is its words. */
export const SEAL_MARK =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2c-3.1 0-4.8 2.4-4.8 5.6 0 3.1-.9 4.7-2.5 6.2h14.6c-1.6-1.5-2.5-3.1-2.5-6.2 0-3.2-1.7-5.6-4.8-5.6z" fill="#3c2008"/><circle cx="12" cy="18.6" r="1.8" fill="#3c2008"/><path d="M9.2 9c.1-1.4.8-2.4 1.8-2.9" fill="none" stroke="#b97c3e" stroke-width="1" stroke-linecap="round"/></svg>';

/** The mark pressed into each wax seal, drawn with a stroke so that the wax sets its colour: a sunrise, a feather and a tick. */
export const SEAL_ICONS: Record<'survive' | 'lean' | 'clean', string> = {
  survive:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 17.5h17M7 17.5a5 5 0 0 1 10 0M12 5.5v2.6M5.2 9.6l1.8 1.8M18.8 9.6l-1.8 1.8"/></g></svg>',
  lean:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 4.5c-8 .2-12.5 4.6-12.5 11l-2 4 3.6-1.6c5.8-.4 10.9-4.2 10.9-13.4z"/><path d="M6.8 17.4 14.5 9.5"/></g></svg>',
  clean:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.8l4.2 4.2L18.6 7.6"/></g></svg>',
};

/** One bell of the track above the board. The clock lights them one at a time. */
export const BELL_PIP =
  '<svg viewBox="0 0 16 20" aria-hidden="true" focusable="false"><path d="M8 1.2c-.8 0-1.3.5-1.3 1.2-2.3.6-3.6 2.4-3.6 5 0 2.9-.6 4.2-1.9 5.6h13.6c-1.3-1.4-1.9-2.7-1.9-5.6 0-2.6-1.3-4.4-3.6-5C9.3 1.7 8.8 1.2 8 1.2z"/><circle cx="8" cy="16.2" r="1.7"/></svg>';

/** A large ink drawing at the foot of each page of the level select: the thing the night is about. */
export const PAGE_MARKS: Record<string, string> = {
  prologue: ICONS.salt!,
  night1: ICONS.bell!,
  night2:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12.4" r="9.2" fill="#e8b85a" stroke="#9c7024" stroke-width="1.2"/><circle cx="12" cy="12.4" r="7.4" fill="#efe3c4"/><g stroke="#4a3a28" stroke-width="1" stroke-linecap="round"><path d="M12 6.2v1.8M12 16.8v1.8M5.8 12.4h1.8M16.4 12.4h1.8"/></g><path d="M12 12.4V8M12 12.4l3.2 2.2" fill="none" stroke="#2a2118" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="12.4" r="1.2" fill="#2a2118"/><circle cx="12" cy="2.2" r="1.3" fill="#9c7024"/></svg>',
  night3:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="21" rx="8.2" ry="2.4" fill="#9c7024"/><ellipse cx="12" cy="20.2" rx="6.8" ry="1.8" fill="#e8b85a"/><rect x="9" y="11.6" width="6" height="8.4" fill="#d9ceb4"/><rect x="13.1" y="11.6" width="1.9" height="8.4" fill="#000" opacity=".14"/><path d="M12 11.2c-1.8-1.6 1.8-2.6 0-4.4-1.6-1.6 1.4-2.4.4-4.4" fill="none" stroke="#4a3a28" stroke-width="1.2" stroke-linecap="round" opacity=".75"/><path d="M12.4 6.8c1.6-.8 3 .2 2.4 1.6" fill="none" stroke="#4a3a28" stroke-width="1" stroke-linecap="round" opacity=".45"/></svg>',
  night4:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4c-4 0-6.6 3-6.6 7.2v9.2l2.1-1.6 2.2 2.2 2.3-2.2 2.3 2.2 2.2-2.2 2.1 1.6V9.6c0-4.2-2.6-7.2-6.6-7.2z" fill="#4a3a28"/><ellipse cx="9.4" cy="10" rx="1.2" ry="1.7" fill="#e8d9b5"/><ellipse cx="14.6" cy="10" rx="1.2" ry="1.7" fill="#e8d9b5"/></svg>',
};
