#include "components/MenuButtonComponentView.h"

#include <rngtk/ThemeColors.h>

namespace rngtk {

using namespace facebook::react;

MenuButtonComponentView::MenuButtonComponentView(RngtkView* view)
    : ComponentView(view),
      button_(gtk_menu_button_new()),
      popover_(gtk_popover_menu_new_from_model(nullptr)),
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
  setViewNativeChild(view_, nullptr);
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
    // An icon beside the label with both, as the theme lays them out, and
    // GTK's arrow alone, after an empty label, with neither.
    if (!newProps.iconName.empty() && !newProps.title.empty()) {
      gtk_menu_button_set_child(
          button,
          currentTheme().createButtonContent(
              newProps.iconName.c_str(), newProps.title.c_str()));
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

} // namespace rngtk
