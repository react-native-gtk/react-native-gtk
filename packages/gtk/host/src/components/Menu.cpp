#include "components/Menu.h"

#include "mounting/ViewWidget.h"

#include <glog/logging.h>

#include <algorithm>
#include <string>
#include <utility>

namespace rngtk {

namespace {

std::string actionName(size_t index) {
  return "item-" + std::to_string(index);
}

void onActionActivated(
    GSimpleAction* action,
    GVariant* /*parameter*/,
    gpointer data) {
  static_cast<Menu*>(data)->onActivated(action);
}

// What an item's shortcut has.
struct ShortcutData {
  Menu* menu;
  size_t index;
};

gboolean
onShortcutActivated(GtkWidget* widget, GVariant* /*args*/, gpointer data) {
  const auto* shortcut = static_cast<ShortcutData*>(data);
  return shortcut->menu->onShortcut(widget, shortcut->index) ? TRUE : FALSE;
}

// Whether the item at `index` opens a submenu: whether any item is in it.
bool hasSubmenu(const std::vector<MenuItem>& items, size_t index) {
  return std::ranges::any_of(items, [index](const MenuItem& item) {
    return item.parent == static_cast<int>(index);
  });
}

// The menu of the items `parent`'s submenu holds, or the menu's own for -1,
// in sections.
GMenu* createMenu(const std::vector<MenuItem>& items, int parent) {
  g_autoptr(GMenu) menu = g_menu_new();
  g_autoptr(GMenu) section = nullptr;
  int sectionIndex = -1;
  for (size_t index = 0; index < items.size(); ++index) {
    const auto& item = items[index];
    if (item.parent != parent) {
      continue;
    }
    if (section == nullptr || item.section != sectionIndex) {
      if (section != nullptr) {
        g_menu_append_section(menu, nullptr, G_MENU_MODEL(section));
        g_clear_object(&section);
      }
      section = g_menu_new();
      sectionIndex = item.section;
    }
    if (hasSubmenu(items, index)) {
      g_autoptr(GMenu) submenu = createMenu(items, static_cast<int>(index));
      g_menu_append_submenu(section, item.label.c_str(), G_MENU_MODEL(submenu));
    } else {
      const std::string action =
          std::string(Menu::kActionGroupName) + "." + actionName(index);
      g_autoptr(GMenuItem) menuItem =
          g_menu_item_new(item.label.c_str(), action.c_str());
      if (!item.shortcut.empty()) {
        // Shown as GTK labels accelerators.
        g_menu_item_set_attribute(
            menuItem, "accel", "s", item.shortcut.c_str());
      }
      g_menu_append_item(section, menuItem);
    }
  }
  if (section != nullptr) {
    g_menu_append_section(menu, nullptr, G_MENU_MODEL(section));
  }
  return g_steal_pointer(&menu);
}

} // namespace

Menu::Menu(std::function<void(int)> onSelect)
    : onSelect_(std::move(onSelect)),
      actions_(g_simple_action_group_new()),
      shortcuts_(g_list_store_new(GTK_TYPE_SHORTCUT)) {}

Menu::~Menu() {
  for (GSimpleAction* action : itemActions_) {
    if (action != nullptr) {
      g_signal_handlers_disconnect_by_data(action, this);
    }
  }
  g_clear_object(&actions_);
  g_clear_object(&model_);
  g_clear_object(&shortcuts_);
}

bool Menu::update(const std::vector<MenuItem>& items) {
  const bool replaced = !showsSameModel(items);
  if (replaced) {
    replaceModel(items);
  }
  updateActions(items);
  items_ = items;
  return replaced;
}

bool Menu::showsSameModel(const std::vector<MenuItem>& items) const {
  if (model_ == nullptr || items_.size() != items.size()) {
    return false;
  }
  for (size_t index = 0; index < items.size(); ++index) {
    if (items_[index].label != items[index].label ||
        items_[index].section != items[index].section ||
        items_[index].parent != items[index].parent ||
        items_[index].checkable != items[index].checkable ||
        items_[index].shortcut != items[index].shortcut) {
      return false;
    }
  }
  return true;
}

void Menu::replaceModel(const std::vector<MenuItem>& items) {
  for (size_t index = 0; index < itemActions_.size(); ++index) {
    if (GSimpleAction* action = itemActions_[index]) {
      g_signal_handlers_disconnect_by_data(action, this);
      g_action_map_remove_action(
          G_ACTION_MAP(actions_), actionName(index).c_str());
    }
  }
  itemActions_.assign(items.size(), nullptr);
  for (size_t index = 0; index < items.size(); ++index) {
    if (hasSubmenu(items, index)) {
      continue;
    }
    const std::string name = actionName(index);
    // A boolean state shows a check mark, which the prop sets: the action
    // handles activate, so GTK does not toggle it.
    g_autoptr(GSimpleAction) action = items[index].checkable
        ? g_simple_action_new_stateful(
              name.c_str(), nullptr, g_variant_new_boolean(FALSE))
        : g_simple_action_new(name.c_str(), nullptr);
    g_signal_connect(action, "activate", G_CALLBACK(onActionActivated), this);
    g_action_map_add_action(G_ACTION_MAP(actions_), G_ACTION(action));
    // The group keeps its own reference, which the item's is.
    itemActions_[index] = action;
  }
  g_clear_object(&model_);
  model_ = createMenu(items, -1);
  replaceShortcuts(items);
}

void Menu::replaceShortcuts(const std::vector<MenuItem>& items) {
  g_list_store_remove_all(shortcuts_);
  for (size_t index = 0; index < items.size(); ++index) {
    const auto& shortcut = items[index].shortcut;
    if (shortcut.empty() || itemActions_[index] == nullptr) {
      continue;
    }
    GtkShortcutTrigger* trigger =
        gtk_shortcut_trigger_parse_string(shortcut.c_str());
    if (trigger == nullptr) {
      LOG(WARNING) << "The menu item \"" << items[index].label
                   << "\" has a shortcut GTK cannot read: " << shortcut;
      continue;
    }
    g_autoptr(GtkShortcut) item = gtk_shortcut_new(
        trigger,
        gtk_callback_action_new(
            onShortcutActivated,
            new ShortcutData{.menu = this, .index = index},
            [](gpointer data) { delete static_cast<ShortcutData*>(data); }));
    g_list_store_append(shortcuts_, item);
  }
}

void Menu::updateActions(const std::vector<MenuItem>& items) {
  for (size_t index = 0; index < items.size(); ++index) {
    GSimpleAction* action = itemActions_[index];
    if (action == nullptr) {
      continue;
    }
    g_simple_action_set_enabled(action, !items[index].disabled);
    if (items[index].checkable) {
      g_simple_action_set_state(
          action, g_variant_new_boolean(items[index].checked));
    }
  }
}

bool Menu::onShortcut(GtkWidget* widget, size_t index) {
  // A disabled item's keys go on, as those under a modal's layer do.
  GSimpleAction* action =
      index < itemActions_.size() ? itemActions_[index] : nullptr;
  if (action == nullptr || !g_action_get_enabled(G_ACTION(action)) ||
      isUnderSurfaceLayer(widget)) {
    return false;
  }
  g_action_activate(G_ACTION(action), nullptr);
  return true;
}

void Menu::onActivated(GSimpleAction* action) {
  const auto found = std::ranges::find(itemActions_, action);
  if (found != itemActions_.end()) {
    onSelect_(static_cast<int>(found - itemActions_.begin()));
  }
}

} // namespace rngtk
