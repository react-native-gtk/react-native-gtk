import {act} from 'react';

import type {Change, Spec} from '../src/NativeClipboard';

// The desktop's clipboard: the text it holds, if any, and the app's
// listeners, which hear its changes.
let text: string | null = null;
let listeners = new Set<(change: Change) => void>();

// Each test starts as a new app does: with nothing on the clipboard, and no
// listeners.
export function reset() {
  text = null;
  listeners = new Set();
}

function changed() {
  listeners.forEach(listener => listener({hasString: text !== null}));
}

// The clipboard's text, or null if it holds none: what the app copied, or
// what copyFromOtherApp put there.
export function clipboardText(): string | null {
  return text;
}

// Copies as another app does: the text, or, with null, something that isn't
// text, such as an image.
export async function copyFromOtherApp(value: string | null): Promise<void> {
  await act(async () => {
    text = value;
    changed();
  });
}

export default {
  setString(value) {
    text = value;
    changed();
  },
  async getString() {
    return text;
  },
  async hasString() {
    return text !== null;
  },
  onChange(listener: (change: Change) => void) {
    listeners.add(listener);
    return {remove: () => listeners.delete(listener)};
  },
  startListening() {},
} as Spec;
