#include "input/KeyboardFocus.h"

#include <rngtk/GRef.h>

#include <algorithm>
#include <utility>
#include <vector>

namespace rngtk {

// Tells a watch its widget's focus changed.
class KeyboardFocusWatches {
 public:
  // Calls `watch` if the focus moving from `before` to `after` gives its
  // widget the focus, or takes it, as `focused` says.
  static void notify(
      const KeyboardFocusWatch& watch,
      GtkWidget* before,
      GtkWidget* after,
      bool focused) {
    if (watch.isFocused(before) != focused &&
        watch.isFocused(after) == focused) {
      watch.changed_(focused);
    }
  }
};

namespace {

// The watches of a widget, on the widget.
constexpr char kWatchesKey[] = "rngtk-keyboard-focus-watches";
// What a window's focus widget was, on the window.
constexpr char kWindowFocusKey[] = "rngtk-keyboard-focus-window";

using Watches = std::vector<const KeyboardFocusWatch*>;

Watches* watchesOf(GtkWidget* widget) {
  return static_cast<Watches*>(
      g_object_get_data(G_OBJECT(widget), kWatchesKey));
}

struct WindowFocus {
  // A reference to the focus widget, or null.
  GtkWidget* focus{nullptr};
  // How many dialogs keep it.
  int kept{0};

  ~WindowFocus() {
    g_clear_object(&focus);
  }
};

// Each widget from `widget` up, which a watch may be on.
std::vector<GObjectRef<GtkWidget>> withAncestors(GtkWidget* widget) {
  std::vector<GObjectRef<GtkWidget>> widgets;
  for (; widget != nullptr; widget = gtk_widget_get_parent(widget)) {
    widgets.emplace_back(GTK_WIDGET(g_object_ref(widget)));
  }
  return widgets;
}

// Notifies the watches on `widgets` whose focus goes from `before` to
// `after`, as `focused` says. A watch may come or go as another runs, so each
// widget's are read as it comes.
void notifyChanged(
    const std::vector<GObjectRef<GtkWidget>>& widgets,
    GtkWidget* before,
    GtkWidget* after,
    bool focused) {
  for (const auto& held : widgets) {
    GtkWidget* widget = held.get();
    const Watches* watches = watchesOf(widget);
    if (watches == nullptr) {
      continue;
    }
    for (const KeyboardFocusWatch* watch : Watches(*watches)) {
      const Watches* current = watchesOf(widget);
      if (current == nullptr ||
          std::ranges::find(*current, watch) == current->end()) {
        continue;
      }
      KeyboardFocusWatches::notify(*watch, before, after, focused);
    }
  }
}

// Not as the window becomes inactive, or active again: its focus widget
// changes only as the focus moves. Nor while a dialog keeps it.
void onFocusWidgetChanged(GObject* root, GParamSpec* /*pspec*/, gpointer data) {
  auto& windowFocus = *static_cast<WindowFocus*>(data);
  GtkWidget* focus = gtk_root_get_focus(GTK_ROOT(root));
  if (focus == windowFocus.focus || windowFocus.kept > 0) {
    return;
  }
  // Held while the watches run, which may move the focus again.
  g_autoptr(GtkWidget) previous = std::exchange(
      windowFocus.focus,
      focus != nullptr ? GTK_WIDGET(g_object_ref(focus)) : nullptr);
  g_autoptr(GtkWidget) heldFocus =
      focus != nullptr ? GTK_WIDGET(g_object_ref(focus)) : nullptr;
  const auto left = withAncestors(previous);
  const auto entered = withAncestors(focus);
  notifyChanged(left, previous, focus, false);
  notifyChanged(entered, previous, focus, true);
}

// Follows the focus widget of the window `widget` is in, if it is in one, from
// now on.
void followWindowFocus(GtkWidget* widget) {
  GtkRoot* root = gtk_widget_get_root(widget);
  if (root == nullptr ||
      g_object_get_data(G_OBJECT(root), kWindowFocusKey) != nullptr) {
    return;
  }
  auto* windowFocus = new WindowFocus();
  if (GtkWidget* focus = gtk_root_get_focus(root)) {
    windowFocus->focus = GTK_WIDGET(g_object_ref(focus));
  }
  g_object_set_data_full(
      G_OBJECT(root), kWindowFocusKey, windowFocus, [](gpointer data) {
        delete static_cast<WindowFocus*>(data);
      });
  g_signal_connect(
      root,
      "notify::focus-widget",
      G_CALLBACK(onFocusWidgetChanged),
      windowFocus);
}

// As a dialog that kept the focus of `window` closes: the focus it gave back
// is the views' again.
void onKeepingDialogClosed(AdwDialog* /*dialog*/, gpointer window) {
  auto* windowFocus = static_cast<WindowFocus*>(
      g_object_get_data(G_OBJECT(window), kWindowFocusKey));
  if (windowFocus == nullptr || --windowFocus->kept > 0) {
    return;
  }
  onFocusWidgetChanged(G_OBJECT(window), nullptr, windowFocus);
}

void onRootChanged(
    GtkWidget* widget,
    GParamSpec* /*pspec*/,
    gpointer /*data*/) {
  followWindowFocus(widget);
}

} // namespace

KeyboardFocusWatch::KeyboardFocusWatch(
    GtkWidget* widget,
    bool withinWidget,
    std::function<void(bool focused)> changed)
    : widget_(widget),
      withinWidget_(withinWidget),
      changed_(std::move(changed)) {
  auto* watches = watchesOf(widget_);
  if (watches == nullptr) {
    watches = new Watches();
    g_object_set_data_full(
        G_OBJECT(widget_), kWatchesKey, watches, [](gpointer data) {
          delete static_cast<Watches*>(data);
        });
  }
  watches->push_back(this);
  rootHandler_ = g_signal_connect(
      widget_, "notify::root", G_CALLBACK(onRootChanged), nullptr);
  followWindowFocus(widget_);
}

KeyboardFocusWatch::~KeyboardFocusWatch() {
  // Unless the widget was disposed of, which disconnects it, as a watch its
  // finalization frees is.
  if (g_signal_handler_is_connected(widget_, rootHandler_)) {
    g_signal_handler_disconnect(widget_, rootHandler_);
  }
  if (auto* watches = watchesOf(widget_)) {
    std::erase(*watches, this);
  }
}

void keepKeyboardFocus(GtkWindow* window, AdwDialog* dialog) {
  followWindowFocus(GTK_WIDGET(window));
  auto* windowFocus = static_cast<WindowFocus*>(
      g_object_get_data(G_OBJECT(window), kWindowFocusKey));
  ++windowFocus->kept;
  g_signal_connect_data(
      dialog,
      "closed",
      G_CALLBACK(onKeepingDialogClosed),
      g_object_ref(window),
      [](gpointer window, GClosure* /*closure*/) { g_object_unref(window); },
      G_CONNECT_DEFAULT);
}

bool KeyboardFocusWatch::isFocused(GtkWidget* focus) const {
  return focus != nullptr &&
      (focus == widget_ ||
       (withinWidget_ && gtk_widget_is_ancestor(focus, widget_)));
}

} // namespace rngtk
