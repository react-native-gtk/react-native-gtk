#include "MenuButtonComponentView.h"

#include <adwaita.h>
#include <glog/logging.h>
#include <rngtk/Slot.h>

namespace rngtk::widgets {

using namespace facebook::react;

MenuButtonComponentView::MenuButtonComponentView(RngtkView* view)
    : ComponentView(view),
      button_(gtk_menu_button_new()),
      // Held, as the button lets it go while it opens the slot's popover.
      popover_(GTK_WIDGET(
          g_object_ref_sink(gtk_popover_menu_new_from_model(nullptr)))),
      menu_([this](int index) {
        if (const auto* emitter = eventEmitterAs<GtkMenuButtonEventEmitter>()) {
          emitter->onSelect({.index = index});
        }
      }) {
  gtk_menu_button_set_popover(GTK_MENU_BUTTON(button_), popover_);
  gtk_widget_insert_action_group(
      button_, Menu::kActionGroupName, menu_.actionGroup());
  // Its items' shortcuts work anywhere in the window, while the button shows.
  GtkEventController* shortcuts =
      gtk_shortcut_controller_new_for_model(menu_.shortcuts());
  gtk_shortcut_controller_set_scope(
      GTK_SHORTCUT_CONTROLLER(shortcuts), GTK_SHORTCUT_SCOPE_GLOBAL);
  gtk_widget_add_controller(button_, shortcuts);
  setViewNativeChild(view_, button_);
}

MenuButtonComponentView::~MenuButtonComponentView() {
  slot_.set(nullptr);
  setViewNativeChild(view_, nullptr);
  g_clear_object(&popover_);
}

void MenuButtonComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "closePopover") {
    gtk_menu_button_popdown(GTK_MENU_BUTTON(button_));
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void MenuButtonComponentView::mountChild(RngtkView* child, int /*index*/) {
  if (slotName(child) != "popover" || slot_.get() != nullptr) {
    LOG(WARNING) << "A MenuButton's child must be its one slot";
    return;
  }
  slot_.set(child);
  gtk_menu_button_set_popover(
      GTK_MENU_BUTTON(button_), GTK_WIDGET(slot_.popover()));
}

void MenuButtonComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child != slot_.get()) {
    return;
  }
  // The items' menu again.
  gtk_menu_button_set_popover(GTK_MENU_BUTTON(button_), popover_);
  slot_.set(nullptr);
}

void MenuButtonComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void MenuButtonComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkMenuButtonProps&>(*props);
  auto* button = GTK_MENU_BUTTON(button_);
  if (!props_ || propsAs<GtkMenuButtonProps>().title != newProps.title ||
      propsAs<GtkMenuButtonProps>().iconName != newProps.iconName) {
    // An icon beside the label with both, as libadwaita lays them out, and
    // GTK's arrow alone, after an empty label, with neither.
    if (!newProps.iconName.empty() && !newProps.title.empty()) {
      GtkWidget* content = adw_button_content_new();
      adw_button_content_set_icon_name(
          ADW_BUTTON_CONTENT(content), newProps.iconName.c_str());
      adw_button_content_set_label(
          ADW_BUTTON_CONTENT(content), newProps.title.c_str());
      gtk_menu_button_set_child(button, content);
    } else if (!newProps.iconName.empty()) {
      gtk_menu_button_set_icon_name(button, newProps.iconName.c_str());
    } else {
      gtk_menu_button_set_label(button, newProps.title.c_str());
    }
  }
  gtk_menu_button_set_primary(button, newProps.primary);
  gtk_widget_set_sensitive(button_, !newProps.disabled);
  if (menu_.update(menuItems(newProps.items))) {
    gtk_popover_menu_set_menu_model(GTK_POPOVER_MENU(popover_), menu_.model());
  }
}

GtkAccessible* MenuButtonComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(button_);
}

std::string MenuButtonComponentView::accessibilityText() const {
  return props_ ? propsAs<GtkMenuButtonProps>().title : std::string();
}

} // namespace rngtk::widgets
