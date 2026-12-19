#pragma once

// Menus, as GTK's popover menus show them, for a component whose props have
// one. Part of the host's public API, versioned with the platform.

#include <gio/gio.h>
#include <gtk/gtk.h>

#include <functional>
#include <string>
#include <vector>

namespace rngtk {

// An item of a menu, or of one of its submenus, in the order they show, as a
// component's props flatten them: what each component's spec has as its own
// struct.
struct MenuItem {
  std::string label;
  // Its menu's section, from 0.
  int section{0};
  // The index of the item whose submenu holds it, or -1 for the menu's own.
  int parent{-1};
  bool disabled{false};
  bool checkable{false};
  bool checked{false};
  // Its shortcut, in GTK's syntax, or empty.
  std::string shortcut;

  bool operator==(const MenuItem& other) const = default;
};

// A component's items, of its spec's struct, as MenuItems.
template <typename Item>
std::vector<MenuItem> menuItems(const std::vector<Item>& items) {
  std::vector<MenuItem> result;
  result.reserve(items.size());
  for (const Item& item : items) {
    result.push_back({
        .label = item.label,
        .section = item.section,
        .parent = item.parent,
        .disabled = item.disabled,
        .checkable = item.checkable,
        .checked = item.checked,
        .shortcut = item.shortcut,
    });
  }
  return result;
}

// A menu's items as GTK's popover menus show them: a GMenu, each item without
// a submenu an action of the menu's own group, which a person choosing it
// activates. An item with a check mark is a boolean action, whose state is
// its prop: choosing it does not change it. An item's shortcut shows beside
// it, and activates its action, which the component's controller takes
// (shortcuts()), unless the item is disabled or a modal's layer covers the
// controller's widget. Main thread only.
class Menu {
 public:
  // The name of the group of the items' actions, which a popover showing the
  // model finds on its parent, where the component inserts it.
  static constexpr char kActionGroupName[] = "menu";

  // `onSelect` gets the index of the item a person chose.
  explicit Menu(std::function<void(int)> onSelect);
  ~Menu();

  Menu(const Menu&) = delete;
  Menu& operator=(const Menu&) = delete;

  GActionGroup* actionGroup() const {
    return G_ACTION_GROUP(actions_);
  }

  // The model of the items last updated, null before.
  GMenuModel* model() const {
    return model_ != nullptr ? G_MENU_MODEL(model_) : nullptr;
  }

  // The items' shortcuts, as a GtkShortcutController takes them
  // (gtk_shortcut_controller_new_for_model), each activating its item's
  // action.
  GListModel* shortcuts() const {
    return G_LIST_MODEL(shortcuts_);
  }

  // Shows `items`: a new model when they show differently, otherwise only
  // their actions' states change. Returns whether the model is new.
  bool update(const std::vector<MenuItem>& items);

  bool empty() const {
    return items_.empty();
  }

  // From an item's action.
  void onActivated(GSimpleAction* action);
  // From an item's shortcut, on `widget`, its controller's. Whether it was
  // handled.
  bool onShortcut(GtkWidget* widget, size_t index);

 private:
  // Whether `items` show as the model has them.
  bool showsSameModel(const std::vector<MenuItem>& items) const;
  void replaceModel(const std::vector<MenuItem>& items);
  void updateActions(const std::vector<MenuItem>& items);
  void replaceShortcuts(const std::vector<MenuItem>& items);

  std::function<void(int)> onSelect_;
  GSimpleActionGroup* actions_;
  GMenu* model_{nullptr};
  GListStore* shortcuts_;
  std::vector<MenuItem> items_;
  // Each item's action, null for an item with a submenu, by its index.
  std::vector<GSimpleAction*> itemActions_;
};

} // namespace rngtk
