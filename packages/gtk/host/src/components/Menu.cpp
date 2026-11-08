#include "components/Menu.h"

#include <algorithm>
#include <string>
#include <type_traits>
#include <unordered_map>
#include <utility>

namespace rngtk {

using namespace facebook::react;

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

// Whether the item at `index` opens a submenu: whether any item is in it.
bool hasSubmenu(const std::vector<MenuItem>& items, size_t index) {
  return std::ranges::any_of(items, [index](const MenuItem& item) {
    return item.parent == static_cast<int>(index);
  });
}

// The menu of the items `parent`'s submenu holds, or the menu's own for -1,
// in sections.
GMenu* createMenu(const std::vector<MenuItem>& items, int parent) {
  GMenu* menu = g_menu_new();
  GMenu* section = nullptr;
  int sectionIndex = -1;
  for (size_t index = 0; index < items.size(); ++index) {
    const auto& item = items[index];
    if (item.parent != parent) {
      continue;
    }
    if (section == nullptr || item.section != sectionIndex) {
      if (section != nullptr) {
        g_menu_append_section(menu, nullptr, G_MENU_MODEL(section));
        g_object_unref(section);
      }
      section = g_menu_new();
      sectionIndex = item.section;
    }
    if (hasSubmenu(items, index)) {
      GMenu* submenu = createMenu(items, static_cast<int>(index));
      g_menu_append_submenu(section, item.label.c_str(), G_MENU_MODEL(submenu));
      g_object_unref(submenu);
    } else {
      const std::string action =
          std::string(Menu::kActionGroupName) + "." + actionName(index);
      g_menu_append(section, item.label.c_str(), action.c_str());
    }
  }
  if (section != nullptr) {
    g_menu_append_section(menu, nullptr, G_MENU_MODEL(section));
    g_object_unref(section);
  }
  return menu;
}

} // namespace

void fromRawValue(
    const PropsParserContext& /*context*/,
    const RawValue& value,
    MenuItem& result) {
  if (!value.hasType<std::unordered_map<std::string, RawValue>>()) {
    return;
  }
  const auto map =
      static_cast<std::unordered_map<std::string, RawValue>>(value);
  const auto read = [&map](const char* key, auto& member) {
    using Member = std::remove_reference_t<decltype(member)>;
    const auto found = map.find(key);
    if (found != map.end() && found->second.hasType<Member>()) {
      member = static_cast<Member>(found->second);
    }
  };
  read("label", result.label);
  read("section", result.section);
  read("parent", result.parent);
  read("disabled", result.disabled);
  read("checkable", result.checkable);
  read("checked", result.checked);
}

void MenuEventEmitter::onSelect(int index) const {
  dispatchEvent("select", [index](facebook::jsi::Runtime& runtime) {
    auto payload = facebook::jsi::Object(runtime);
    payload.setProperty(runtime, "index", index);
    return payload;
  });
}

Menu::Menu(std::function<void(int)> onSelect)
    : onSelect_(std::move(onSelect)), actions_(g_simple_action_group_new()) {}

Menu::~Menu() {
  for (GSimpleAction* action : itemActions_) {
    if (action != nullptr) {
      g_signal_handlers_disconnect_by_data(action, this);
    }
  }
  g_object_unref(actions_);
  if (model_ != nullptr) {
    g_object_unref(model_);
  }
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
        items_[index].checkable != items[index].checkable) {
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
    GSimpleAction* action = items[index].checkable
        ? g_simple_action_new_stateful(
              name.c_str(), nullptr, g_variant_new_boolean(FALSE))
        : g_simple_action_new(name.c_str(), nullptr);
    g_signal_connect(action, "activate", G_CALLBACK(onActionActivated), this);
    g_action_map_add_action(G_ACTION_MAP(actions_), G_ACTION(action));
    // The group keeps its own reference.
    g_object_unref(action);
    itemActions_[index] = action;
  }
  if (model_ != nullptr) {
    g_object_unref(model_);
  }
  model_ = createMenu(items, -1);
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

void Menu::onActivated(GSimpleAction* action) {
  const auto found = std::ranges::find(itemActions_, action);
  if (found != itemActions_.end()) {
    onSelect_(static_cast<int>(found - itemActions_.begin()));
  }
}

} // namespace rngtk
