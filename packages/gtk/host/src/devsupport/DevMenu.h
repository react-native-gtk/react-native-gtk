#pragma once

#include "components/Menu.h"

#include <gtk/gtk.h>

#include <functional>
#include <vector>

namespace rngtk {

class AppWindow;

// React Native's dev menu, as Android's dev options dialog and iOS's
// RCTDevMenu show theirs: GTK's popover menu, over the active window, which
// Ctrl+M opens there, as in Android's emulator, unless the app takes Ctrl+M
// itself. It closes on a choice, Escape or a click outside. Main thread only.
class DevMenu {
 public:
  // An item, and what choosing it does.
  struct Item {
    MenuItem item;
    std::function<void()> choose;
  };

  // `items` gives the items as they are each time the menu opens.
  explicit DevMenu(std::function<std::vector<Item>()> items);
  ~DevMenu();
  DevMenu(const DevMenu&) = delete;
  DevMenu& operator=(const DevMenu&) = delete;

  // Where the menu opens: the active window, or null for none. An open menu
  // closes as the window stops being active. Call before the window goes.
  void setWindow(AppWindow* window);

  // Opens the menu over the window, once it shows a surface.
  void show();

 private:
  static gboolean onShortcut(GtkWidget* window, GVariant* args, gpointer data);
  void choose(int index);

  std::function<std::vector<Item>()> items_;
  // The items the menu shows.
  std::vector<Item> shown_;
  Menu menu_;
  GtkWidget* popover_;
  AppWindow* window_{nullptr};
  // Ctrl+M's, which the window owns.
  GtkEventController* shortcut_{nullptr};
};

} // namespace rngtk
