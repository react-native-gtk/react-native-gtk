---
title: Clipboard
description: Copy text to the clipboard, and paste what the user copied.
---

`@react-native-gtk/clipboard` copies to and pastes from the desktop's clipboard, the one GTK's
widgets use, so a `TextInput`'s Ctrl+V pastes what the app copied, and the app pastes what the
user copied anywhere. It has text for now.

```sh
npm install @react-native-gtk/clipboard
```

```tsx
import {Clipboard} from '@react-native-gtk/clipboard';

Clipboard.setString('https://example.com/notes/42');

const text = await Clipboard.getString();
if (text !== null) {
  setDraft(text);
}
```

Copying is immediate, and the app holds what it copied until something else is copied or the app
quits. Pasting is asynchronous, since the text comes from whichever app copied it. `getString`
resolves with `null` when the clipboard holds no text, such as when the user copied an image.

On Wayland, the desktop tells an app what's on the clipboard as one of its windows takes the focus,
so while none has it, the app sees what was there then. Paste as the user asks to, such as from a
Paste button or a shortcut, rather than as the app starts.

## Changes

```tsx
const [canPaste, setCanPaste] = useState(false);

useEffect(() => {
  Clipboard.hasString().then(setCanPaste);
  const subscription = Clipboard.addListener(({hasString}) => setCanPaste(hasString));
  return () => subscription.remove();
}, []);
```

`hasString` says whether the clipboard holds text without reading it, and the listener hears each
change, as this app or another copies, to enable a Paste button only when there's something to
paste. What another app copied comes as one of the app's windows takes the focus.

## Testing

In [Jest](/guides/testing-apps/#clipboard-files-notifications-and-video),
`@react-native-gtk/clipboard/jest` keeps the clipboard in memory: `clipboardText()` gives what the
app copied, and `copyFromOtherApp(text)` copies as another app.
