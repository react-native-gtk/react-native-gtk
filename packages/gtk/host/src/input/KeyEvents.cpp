#include "input/KeyEvents.h"

#include <linux/input-event-codes.h>

#include <string_view>
#include <unordered_set>
#include <utility>

namespace rngtk {

namespace {

// What follows a surface's keys, on its window or popover.
constexpr char kSurfaceKeysKey[] = "rngtk-surface-keys";

constexpr std::string_view kUnidentified = "Unidentified";

// Where a key is, from its evdev code, as W3C's code names it for the
// standard layout's keys, as browsers do on Linux.
std::string_view codeOf(guint evdevCode) {
  switch (evdevCode) {
    case KEY_ESC:
      return "Escape";
    case KEY_1:
      return "Digit1";
    case KEY_2:
      return "Digit2";
    case KEY_3:
      return "Digit3";
    case KEY_4:
      return "Digit4";
    case KEY_5:
      return "Digit5";
    case KEY_6:
      return "Digit6";
    case KEY_7:
      return "Digit7";
    case KEY_8:
      return "Digit8";
    case KEY_9:
      return "Digit9";
    case KEY_0:
      return "Digit0";
    case KEY_MINUS:
      return "Minus";
    case KEY_EQUAL:
      return "Equal";
    case KEY_BACKSPACE:
      return "Backspace";
    case KEY_TAB:
      return "Tab";
    case KEY_Q:
      return "KeyQ";
    case KEY_W:
      return "KeyW";
    case KEY_E:
      return "KeyE";
    case KEY_R:
      return "KeyR";
    case KEY_T:
      return "KeyT";
    case KEY_Y:
      return "KeyY";
    case KEY_U:
      return "KeyU";
    case KEY_I:
      return "KeyI";
    case KEY_O:
      return "KeyO";
    case KEY_P:
      return "KeyP";
    case KEY_LEFTBRACE:
      return "BracketLeft";
    case KEY_RIGHTBRACE:
      return "BracketRight";
    case KEY_ENTER:
      return "Enter";
    case KEY_LEFTCTRL:
      return "ControlLeft";
    case KEY_A:
      return "KeyA";
    case KEY_S:
      return "KeyS";
    case KEY_D:
      return "KeyD";
    case KEY_F:
      return "KeyF";
    case KEY_G:
      return "KeyG";
    case KEY_H:
      return "KeyH";
    case KEY_J:
      return "KeyJ";
    case KEY_K:
      return "KeyK";
    case KEY_L:
      return "KeyL";
    case KEY_SEMICOLON:
      return "Semicolon";
    case KEY_APOSTROPHE:
      return "Quote";
    case KEY_GRAVE:
      return "Backquote";
    case KEY_LEFTSHIFT:
      return "ShiftLeft";
    case KEY_BACKSLASH:
      return "Backslash";
    case KEY_Z:
      return "KeyZ";
    case KEY_X:
      return "KeyX";
    case KEY_C:
      return "KeyC";
    case KEY_V:
      return "KeyV";
    case KEY_B:
      return "KeyB";
    case KEY_N:
      return "KeyN";
    case KEY_M:
      return "KeyM";
    case KEY_COMMA:
      return "Comma";
    case KEY_DOT:
      return "Period";
    case KEY_SLASH:
      return "Slash";
    case KEY_RIGHTSHIFT:
      return "ShiftRight";
    case KEY_KPASTERISK:
      return "NumpadMultiply";
    case KEY_LEFTALT:
      return "AltLeft";
    case KEY_SPACE:
      return "Space";
    case KEY_CAPSLOCK:
      return "CapsLock";
    case KEY_F1:
      return "F1";
    case KEY_F2:
      return "F2";
    case KEY_F3:
      return "F3";
    case KEY_F4:
      return "F4";
    case KEY_F5:
      return "F5";
    case KEY_F6:
      return "F6";
    case KEY_F7:
      return "F7";
    case KEY_F8:
      return "F8";
    case KEY_F9:
      return "F9";
    case KEY_F10:
      return "F10";
    case KEY_NUMLOCK:
      return "NumLock";
    case KEY_SCROLLLOCK:
      return "ScrollLock";
    case KEY_KP7:
      return "Numpad7";
    case KEY_KP8:
      return "Numpad8";
    case KEY_KP9:
      return "Numpad9";
    case KEY_KPMINUS:
      return "NumpadSubtract";
    case KEY_KP4:
      return "Numpad4";
    case KEY_KP5:
      return "Numpad5";
    case KEY_KP6:
      return "Numpad6";
    case KEY_KPPLUS:
      return "NumpadAdd";
    case KEY_KP1:
      return "Numpad1";
    case KEY_KP2:
      return "Numpad2";
    case KEY_KP3:
      return "Numpad3";
    case KEY_KP0:
      return "Numpad0";
    case KEY_KPDOT:
      return "NumpadDecimal";
    case KEY_102ND:
      return "IntlBackslash";
    case KEY_F11:
      return "F11";
    case KEY_F12:
      return "F12";
    case KEY_RO:
      return "IntlRo";
    case KEY_KPENTER:
      return "NumpadEnter";
    case KEY_RIGHTCTRL:
      return "ControlRight";
    case KEY_KPSLASH:
      return "NumpadDivide";
    case KEY_SYSRQ:
      return "PrintScreen";
    case KEY_RIGHTALT:
      return "AltRight";
    case KEY_HOME:
      return "Home";
    case KEY_UP:
      return "ArrowUp";
    case KEY_PAGEUP:
      return "PageUp";
    case KEY_LEFT:
      return "ArrowLeft";
    case KEY_RIGHT:
      return "ArrowRight";
    case KEY_END:
      return "End";
    case KEY_DOWN:
      return "ArrowDown";
    case KEY_PAGEDOWN:
      return "PageDown";
    case KEY_INSERT:
      return "Insert";
    case KEY_DELETE:
      return "Delete";
    case KEY_KPEQUAL:
      return "NumpadEqual";
    case KEY_PAUSE:
      return "Pause";
    case KEY_KPCOMMA:
      return "NumpadComma";
    case KEY_HANGEUL:
      return "Lang1";
    case KEY_HANJA:
      return "Lang2";
    case KEY_YEN:
      return "IntlYen";
    case KEY_LEFTMETA:
      return "MetaLeft";
    case KEY_RIGHTMETA:
      return "MetaRight";
    case KEY_COMPOSE:
      return "ContextMenu";
    case KEY_F13:
      return "F13";
    case KEY_F14:
      return "F14";
    case KEY_F15:
      return "F15";
    case KEY_F16:
      return "F16";
    case KEY_F17:
      return "F17";
    case KEY_F18:
      return "F18";
    case KEY_F19:
      return "F19";
    case KEY_F20:
      return "F20";
    case KEY_F21:
      return "F21";
    case KEY_F22:
      return "F22";
    case KEY_F23:
      return "F23";
    case KEY_F24:
      return "F24";
    default:
      return kUnidentified;
  }
}

// The names W3C gives the keys that type no character.
std::string_view namedKeyOf(guint keyval) {
  switch (keyval) {
    case GDK_KEY_Return:
    case GDK_KEY_ISO_Enter:
    case GDK_KEY_KP_Enter:
      return "Enter";
    case GDK_KEY_Tab:
    case GDK_KEY_ISO_Left_Tab:
    case GDK_KEY_KP_Tab:
      return "Tab";
    case GDK_KEY_BackSpace:
      return "Backspace";
    case GDK_KEY_Escape:
      return "Escape";
    case GDK_KEY_Delete:
    case GDK_KEY_KP_Delete:
      return "Delete";
    case GDK_KEY_Insert:
    case GDK_KEY_KP_Insert:
      return "Insert";
    case GDK_KEY_Home:
    case GDK_KEY_KP_Home:
      return "Home";
    case GDK_KEY_End:
    case GDK_KEY_KP_End:
      return "End";
    case GDK_KEY_Page_Up:
    case GDK_KEY_KP_Page_Up:
      return "PageUp";
    case GDK_KEY_Page_Down:
    case GDK_KEY_KP_Page_Down:
      return "PageDown";
    case GDK_KEY_Left:
    case GDK_KEY_KP_Left:
      return "ArrowLeft";
    case GDK_KEY_Right:
    case GDK_KEY_KP_Right:
      return "ArrowRight";
    case GDK_KEY_Up:
    case GDK_KEY_KP_Up:
      return "ArrowUp";
    case GDK_KEY_Down:
    case GDK_KEY_KP_Down:
      return "ArrowDown";
    case GDK_KEY_KP_Begin:
      return "Clear";
    case GDK_KEY_Shift_L:
    case GDK_KEY_Shift_R:
      return "Shift";
    case GDK_KEY_Control_L:
    case GDK_KEY_Control_R:
      return "Control";
    case GDK_KEY_Alt_L:
    case GDK_KEY_Alt_R:
    // What XKB's layouts make of Alt with Shift.
    case GDK_KEY_Meta_L:
    case GDK_KEY_Meta_R:
      return "Alt";
    case GDK_KEY_ISO_Level3_Shift:
      return "AltGraph";
    case GDK_KEY_Super_L:
    case GDK_KEY_Super_R:
      return "Meta";
    case GDK_KEY_Caps_Lock:
      return "CapsLock";
    case GDK_KEY_Num_Lock:
      return "NumLock";
    case GDK_KEY_Scroll_Lock:
      return "ScrollLock";
    case GDK_KEY_Menu:
      return "ContextMenu";
    case GDK_KEY_Print:
      return "PrintScreen";
    case GDK_KEY_Pause:
      return "Pause";
    case GDK_KEY_Multi_key:
      return "Compose";
    default:
      break;
  }
  if (keyval >= GDK_KEY_F1 && keyval <= GDK_KEY_F24) {
    return std::string_view(gdk_keyval_name(keyval));
  }
  if (keyval >= GDK_KEY_dead_grave &&
      keyval <= GDK_KEY_dead_longsolidusoverlay) {
    return "Dead";
  }
  return kUnidentified;
}

// The character the key types, or W3C's name for the key.
std::string keyOf(guint keyval) {
  const gunichar character = gdk_keyval_to_unicode(keyval);
  if (character != 0 && !g_unichar_iscntrl(character)) {
    char utf8[6];
    return {utf8, static_cast<size_t>(g_unichar_to_utf8(character, utf8))};
  }
  return std::string(namedKeyOf(keyval));
}

// The modifier keys on the left, and Shift, Control and Meta on the right,
// whose key is the modifier whatever the other modifiers held, as W3C says.
// The right Alt is what the layout makes it: Alt, or AltGraph.
std::string_view modifierKeyOf(std::string_view code) {
  if (code == "ShiftLeft" || code == "ShiftRight") {
    return "Shift";
  }
  if (code == "ControlLeft" || code == "ControlRight") {
    return "Control";
  }
  if (code == "AltLeft") {
    return "Alt";
  }
  if (code == "MetaLeft" || code == "MetaRight") {
    return "Meta";
  }
  return {};
}

// The modifier a key is, which W3C counts as held while the key is down,
// where GDK's state counts it only from the next event on.
GdkModifierType maskOf(std::string_view key) {
  if (key == "Shift") {
    return GDK_SHIFT_MASK;
  }
  if (key == "Control") {
    return GDK_CONTROL_MASK;
  }
  if (key == "Alt") {
    return GDK_ALT_MASK;
  }
  if (key == "Meta") {
    return GDK_SUPER_MASK;
  }
  return GdkModifierType{};
}

struct SurfaceKeys {
  SendKeyEvent send;
  // The keys held down, by keycode, which press again as they repeat.
  std::unordered_set<guint> held;
};

void sendKeyEvent(
    GtkEventControllerKey* controller,
    guint keyval,
    guint keycode,
    GdkModifierType state,
    bool pressed,
    SurfaceKeys& keys) {
  // Evdev's codes, which GDK's are 8 more than, as XKB's.
  const std::string_view code = codeOf(keycode - 8);
  bool repeat = false;
  if (pressed) {
    repeat = !keys.held.insert(keycode).second;
  } else {
    keys.held.erase(keycode);
  }
  const std::string_view modifierKey = modifierKeyOf(code);
  std::string key =
      modifierKey.empty() ? keyOf(keyval) : std::string(modifierKey);
  GdkModifierType modifiers = state;
  if (const GdkModifierType own = maskOf(key); own != 0) {
    modifiers = pressed ? GdkModifierType(modifiers | own)
                        : GdkModifierType(modifiers & ~own);
  }
  const KeyEvent event{
      .key = std::move(key),
      .code = std::string(code),
      .altKey = (modifiers & GDK_ALT_MASK) != 0,
      .ctrlKey = (modifiers & GDK_CONTROL_MASK) != 0,
      .metaKey = (modifiers & (GDK_SUPER_MASK | GDK_META_MASK)) != 0,
      .shiftKey = (modifiers & GDK_SHIFT_MASK) != 0,
      .repeat = repeat,
  };
  GtkWidget* surface =
      gtk_event_controller_get_widget(GTK_EVENT_CONTROLLER(controller));
  GtkRoot* root = gtk_widget_get_root(surface);
  GtkWidget* focus = root != nullptr ? gtk_root_get_focus(root) : nullptr;
  // Each surface sends the keys of the focus in it: a popover's, which a
  // window without a grab on it gets too, are the popover's.
  if (focus != nullptr && GTK_WIDGET(gtk_widget_get_native(focus)) == surface) {
    keys.send(focus, pressed, event);
  }
}

gboolean onKeyPressed(
    GtkEventControllerKey* controller,
    guint keyval,
    guint keycode,
    GdkModifierType state,
    gpointer data) {
  sendKeyEvent(
      controller,
      keyval,
      keycode,
      state,
      /*pressed=*/true,
      *static_cast<SurfaceKeys*>(data));
  // The window's widgets handle it as they would without.
  return FALSE;
}

void onKeyReleased(
    GtkEventControllerKey* controller,
    guint keyval,
    guint keycode,
    GdkModifierType state,
    gpointer data) {
  sendKeyEvent(
      controller,
      keyval,
      keycode,
      state,
      /*pressed=*/false,
      *static_cast<SurfaceKeys*>(data));
}

// An inactive window gets no releases, so its keys are released.
void onActiveChanged(GObject* window, GParamSpec* /*pspec*/, gpointer data) {
  if (!gtk_window_is_active(GTK_WINDOW(window))) {
    static_cast<SurfaceKeys*>(data)->held.clear();
  }
}

// Nor does a popover once it hides, as Escape's press closes it.
void onPopoverUnmapped(GtkWidget* /*popover*/, gpointer data) {
  static_cast<SurfaceKeys*>(data)->held.clear();
}

void followNativeKeys(GtkWidget* widget, SendKeyEvent send) {
  GtkNative* native = gtk_widget_get_root(widget) != nullptr
      ? gtk_widget_get_native(widget)
      : nullptr;
  if (native == nullptr ||
      g_object_get_data(G_OBJECT(native), kSurfaceKeysKey) != nullptr) {
    return;
  }
  auto* keys = new SurfaceKeys{.send = send};
  g_object_set_data_full(
      G_OBJECT(native), kSurfaceKeysKey, keys, [](gpointer data) {
        delete static_cast<SurfaceKeys*>(data);
      });
  GtkEventController* controller = gtk_event_controller_key_new();
  gtk_event_controller_set_name(controller, "rngtk-surface-keys");
  gtk_event_controller_set_propagation_phase(controller, GTK_PHASE_CAPTURE);
  g_signal_connect(controller, "key-pressed", G_CALLBACK(onKeyPressed), keys);
  g_signal_connect(controller, "key-released", G_CALLBACK(onKeyReleased), keys);
  gtk_widget_add_controller(GTK_WIDGET(native), controller);
  if (GTK_IS_WINDOW(native)) {
    g_signal_connect(
        native, "notify::is-active", G_CALLBACK(onActiveChanged), keys);
  } else {
    g_signal_connect(native, "unmap", G_CALLBACK(onPopoverUnmapped), keys);
  }
}

void onRootChanged(GtkWidget* widget, GParamSpec* /*pspec*/, gpointer data) {
  followNativeKeys(widget, reinterpret_cast<SendKeyEvent>(data));
}

} // namespace

void followSurfaceKeys(GtkWidget* widget, SendKeyEvent send) {
  // A widget a popover holds gets its root as the popover gets a parent.
  g_signal_connect(
      widget,
      "notify::root",
      G_CALLBACK(onRootChanged),
      reinterpret_cast<gpointer>(send));
  followNativeKeys(widget, send);
}

} // namespace rngtk
