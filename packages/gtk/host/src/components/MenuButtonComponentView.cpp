#include "components/MenuButtonComponentView.h"

#include <react/renderer/core/propsConversions.h>

#include <algorithm>
#include <string>
#include <type_traits>
#include <unordered_map>

namespace rngtk {

using namespace facebook::react;

const char MenuButtonComponentName[] = "GtkMenuButton";

namespace {

// The group of the button's actions, which its popover finds as its child.
constexpr char kActionGroupName[] = "menu";

std::string actionName(size_t index) {
  return "item-" + std::to_string(index);
}

void onActionActivated(
    GSimpleAction* action,
    GVariant* /*parameter*/,
    gpointer data) {
  static_cast<MenuButtonComponentView*>(data)->onActivated(action);
}

// Whether the item at `index` opens a submenu: whether any item is in it.
bool hasSubmenu(const std::vector<MenuButtonItem>& items, size_t index) {
  return std::ranges::any_of(items, [index](const MenuButtonItem& item) {
    return item.parent == static_cast<int>(index);
  });
}

// The menu of the items `parent`'s submenu holds, or the menu's own for -1,
// in sections.
GMenu* createMenu(const std::vector<MenuButtonItem>& items, int parent) {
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
      g_menu_append_submenu(
          section, item.label.c_str(), G_MENU_MODEL(submenu));
      g_object_unref(submenu);
    } else {
      const std::string action =
          std::string(kActionGroupName) + "." + actionName(index);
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
    MenuButtonItem& result) {
  if (!value.hasType<std::unordered_map<std::string, RawValue>>()) {
    return;
  }
  const auto map = static_cast<std::unordered_map<std::string, RawValue>>(value);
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

MenuButtonProps::MenuButtonProps(
    const PropsParserContext& context,
    const MenuButtonProps& sourceProps,
    const RawProps& rawProps)
    : ViewProps(context, sourceProps, rawProps),
      title(convertRawProp(
          context,
          rawProps,
          "title",
          sourceProps.title,
          std::string{})),
      iconName(convertRawProp(
          context,
          rawProps,
          "iconName",
          sourceProps.iconName,
          std::string{})),
      primary(convertRawProp(
          context,
          rawProps,
          "primary",
          sourceProps.primary,
          false)),
      disabled(convertRawProp(
          context,
          rawProps,
          "disabled",
          sourceProps.disabled,
          false)),
      items(convertRawProp(
          context,
          rawProps,
          "items",
          sourceProps.items,
          std::vector<MenuButtonItem>{})) {}

void MenuButtonEventEmitter::onSelect(int index) const {
  dispatchEvent("select", [index](facebook::jsi::Runtime& runtime) {
    auto payload = facebook::jsi::Object(runtime);
    payload.setProperty(runtime, "index", index);
    return payload;
  });
}

MenuButtonComponentView::MenuButtonComponentView(RngtkView* view)
    : ComponentView(view),
      button_(gtk_menu_button_new()),
      popover_(gtk_popover_menu_new_from_model(nullptr)),
      actions_(g_simple_action_group_new()) {
  gtk_menu_button_set_popover(GTK_MENU_BUTTON(button_), popover_);
  gtk_widget_insert_action_group(
      button_, kActionGroupName, G_ACTION_GROUP(actions_));
  setViewNativeChild(view_, button_);
}

MenuButtonComponentView::~MenuButtonComponentView() {
  for (GSimpleAction* action : itemActions_) {
    if (action != nullptr) {
      g_signal_handlers_disconnect_by_data(action, this);
    }
  }
  setViewNativeChild(view_, nullptr);
  g_object_unref(actions_);
}

void MenuButtonComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

bool MenuButtonComponentView::showsSameMenu(
    const std::vector<MenuButtonItem>& items) const {
  if (!props_) {
    return false;
  }
  const auto& shown = propsAs<MenuButtonProps>().items;
  if (shown.size() != items.size()) {
    return false;
  }
  for (size_t index = 0; index < items.size(); ++index) {
    if (shown[index].label != items[index].label ||
        shown[index].section != items[index].section ||
        shown[index].parent != items[index].parent ||
        shown[index].checkable != items[index].checkable) {
      return false;
    }
  }
  return true;
}

void MenuButtonComponentView::replaceMenu(
    const std::vector<MenuButtonItem>& items) {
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
  GMenu* menu = createMenu(items, -1);
  gtk_popover_menu_set_menu_model(GTK_POPOVER_MENU(popover_), G_MENU_MODEL(menu));
  g_object_unref(menu);
}

void MenuButtonComponentView::updateActions(
    const std::vector<MenuButtonItem>& items) {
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

void MenuButtonComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const MenuButtonProps&>(*props);
  auto* button = GTK_MENU_BUTTON(button_);
  if (!props_ || propsAs<MenuButtonProps>().title != newProps.title ||
      propsAs<MenuButtonProps>().iconName != newProps.iconName) {
    // An icon beside the label with both, as libadwaita's AdwButtonContent
    // lays them out, and GTK's arrow alone, after an empty label, with
    // neither.
    if (!newProps.iconName.empty() && !newProps.title.empty()) {
      GtkWidget* content = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 6);
      gtk_widget_set_halign(content, GTK_ALIGN_CENTER);
      gtk_box_append(
          GTK_BOX(content),
          gtk_image_new_from_icon_name(newProps.iconName.c_str()));
      gtk_box_append(
          GTK_BOX(content), gtk_label_new(newProps.title.c_str()));
      gtk_menu_button_set_child(button, content);
    } else if (!newProps.iconName.empty()) {
      gtk_menu_button_set_icon_name(button, newProps.iconName.c_str());
    } else {
      gtk_menu_button_set_label(button, newProps.title.c_str());
    }
  }
  gtk_menu_button_set_primary(button, newProps.primary);
  gtk_widget_set_sensitive(button_, !newProps.disabled);
  if (!showsSameMenu(newProps.items)) {
    replaceMenu(newProps.items);
  }
  updateActions(newProps.items);
}

GtkAccessible* MenuButtonComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(button_);
}

void MenuButtonComponentView::onActivated(GSimpleAction* action) {
  const auto found = std::ranges::find(itemActions_, action);
  if (found == itemActions_.end()) {
    return;
  }
  if (const auto* emitter = eventEmitterAs<MenuButtonEventEmitter>()) {
    emitter->onSelect(static_cast<int>(found - itemActions_.begin()));
  }
}

} // namespace rngtk
