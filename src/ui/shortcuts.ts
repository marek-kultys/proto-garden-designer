/** Inputs that hold no text, where a key press is not somebody typing. */
const NOT_TEXT = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color']);

/**
 * Whether a key press belongs to a box being typed in, not to a shortcut.
 *
 * Asked of what the control takes rather than of its tag: a slider is an INPUT
 * too, and it keeps the focus after it is let go, so treating every INPUT alike
 * switched off undo, save and delete until something else was clicked.
 */
export function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !NOT_TEXT.has(target.type);
  return target instanceof HTMLTextAreaElement;
}

/** Whether a dialog is in front, so that what is behind it should keep still. */
export function dialogIsOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}
