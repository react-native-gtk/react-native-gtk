#pragma once

// The key events of a window or a popover, as React Native's onKeyDown and
// onKeyUp report them (W3C's KeyboardEvent), for the view with the keyboard
// focus, as Android sends them (JSKeyDispatcher).

#include <gtk/gtk.h>

#include <string>

namespace rngtk {

struct KeyEvent {
  // The key's value, as the layout and the modifiers make it: "a", "A",
  // "Enter", "ArrowLeft".
  std::string key;
  // The physical key, whatever the layout: "KeyA", "Enter", "ArrowLeft".
  std::string code;
  bool altKey{false};
  bool ctrlKey{false};
  bool metaKey{false};
  bool shiftKey{false};
  // Whether the key is held, repeating.
  bool repeat{false};
};

// What a surface's key events go to: the window's focus widget, in the
// surface, and the event, `pressed` for a key down, otherwise a key up.
using SendKeyEvent =
    void (*)(GtkWidget* focus, bool pressed, const KeyEvent& event);

// Sends the key events of the surface `widget` is in, its window or the
// popover that holds it (its GtkNative), while it is in a window, to `send`,
// as GTK gets them, before any widget handles them, as Android sends them
// before its views do: a popover takes the keys typed in it, which its grab
// keeps from the window. Each surface's go to `send` once, however many of
// its widgets call this, each once. Main thread only.
void followSurfaceKeys(GtkWidget* widget, SendKeyEvent send);

} // namespace rngtk
