#include "components/MenuButtonComponentView.h"

#include <react/renderer/core/propsConversions.h>

#include <string>

namespace rngtk {

using namespace facebook::react;

const char MenuButtonComponentName[] = "GtkMenuButton";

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
          std::vector<MenuItem>{})) {}

MenuButtonComponentView::MenuButtonComponentView(RngtkView* view)
    : ComponentView(view),
      button_(gtk_menu_button_new()),
      popover_(gtk_popover_menu_new_from_model(nullptr)),
      menu_([this](int index) {
        if (const auto* emitter = eventEmitterAs<MenuEventEmitter>()) {
          emitter->onSelect(index);
        }
      }) {
  gtk_menu_button_set_popover(GTK_MENU_BUTTON(button_), popover_);
  gtk_widget_insert_action_group(
      button_, Menu::kActionGroupName, menu_.actionGroup());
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
      gtk_box_append(GTK_BOX(content), gtk_label_new(newProps.title.c_str()));
      gtk_menu_button_set_child(button, content);
    } else if (!newProps.iconName.empty()) {
      gtk_menu_button_set_icon_name(button, newProps.iconName.c_str());
    } else {
      gtk_menu_button_set_label(button, newProps.title.c_str());
    }
  }
  gtk_menu_button_set_primary(button, newProps.primary);
  gtk_widget_set_sensitive(button_, !newProps.disabled);
  if (menu_.update(newProps.items)) {
    gtk_popover_menu_set_menu_model(GTK_POPOVER_MENU(popover_), menu_.model());
  }
}

GtkAccessible* MenuButtonComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(button_);
}

} // namespace rngtk
