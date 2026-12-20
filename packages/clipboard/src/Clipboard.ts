import NativeClipboard from './NativeClipboard';

/** What the clipboard holds, which {@link Clipboard.addListener}'s listener gets as it changes. */
export type ClipboardChange = {
  /** Whether it holds text, which {@link Clipboard.getString} gives. */
  hasString: boolean;
};

/**
 * The desktop's clipboard, which apps copy to and paste from: text, for now.
 *
 * Copying is immediate, and the app holds what it copied, which other apps
 * paste, until something else is copied or the app quits. Pasting is
 * asynchronous, as the text comes from whichever app copied it. On Wayland,
 * the desktop tells an app what's on the clipboard as one of its windows
 * takes the focus, so while none has it, the app sees what was there then:
 * paste as the user asks to, such as from a Paste button.
 *
 * @example
 * ```tsx
 * Clipboard.setString(link);
 *
 * const text = await Clipboard.getString();
 * if (text !== null) {
 *   setDraft(text);
 * }
 * ```
 */
export const Clipboard = {
  /**
   * Copies `text`, which other apps, and this one, then paste.
   *
   * @param text What to copy.
   */
  setString(text: string): void {
    NativeClipboard.setString(text);
  },
  /**
   * Pastes the clipboard's text. Resolves with `null` if the clipboard holds
   * none, such as when it holds an image, and rejects with GTK's message if
   * reading it fails.
   */
  getString(): Promise<string | null> {
    return NativeClipboard.getString();
  },
  /**
   * Whether the clipboard holds text, without reading it: to enable a Paste
   * button only when there's something to paste.
   */
  hasString(): Promise<boolean> {
    return NativeClipboard.hasString();
  },
  /**
   * Calls `listener` each time the clipboard changes, as this app or another
   * copies. On Wayland, what another app copied comes as one of the app's
   * windows takes the focus.
   *
   * @param listener Called with what the clipboard holds.
   * @returns A subscription, whose `remove()` stops it.
   */
  addListener(listener: (change: ClipboardChange) => void): {remove(): void} {
    const subscription = NativeClipboard.onChange(listener);
    NativeClipboard.startListening();
    return subscription;
  },
};
