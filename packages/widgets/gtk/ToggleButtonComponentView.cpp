#include "ToggleButtonComponentView.h"

#include "ButtonLook.h"

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

const char* appearanceClass(GtkToggleButtonAppearance appearance) {
  switch (appearance) {
    case GtkToggleButtonAppearance::None:
      return nullptr;
    case GtkToggleButtonAppearance::Flat:
      return "flat";
  }
  return nullptr;
}

} // namespace

ToggleButtonComponentView::ToggleButtonComponentView(RngtkView* view)
    : ComponentView(view), button_(gtk_toggle_button_new()) {
  g_signal_connect(button_, "toggled", G_CALLBACK(onToggled), this);
  setViewNativeChild(view_, button_);
}

ToggleButtonComponentView::~ToggleButtonComponentView() {
  g_signal_handlers_disconnect_by_data(button_, this);
  setViewNativeChild(view_, nullptr);
}

void ToggleButtonComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setActive") {
    setActive(args[0].asBool());
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void ToggleButtonComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkToggleButtonProps&>(*props);
  const auto* oldProps = props_ ? &propsAs<GtkToggleButtonProps>() : nullptr;
  if (oldProps == nullptr || oldProps->title != newProps.title ||
      oldProps->iconName != newProps.iconName) {
    setButtonContent(GTK_BUTTON(button_), newProps.title, newProps.iconName);
  }
  // As Switch's value, active applies only when it changes from what was
  // applied.
  if (oldProps == nullptr || oldProps->active != newProps.active) {
    setActive(newProps.active);
  }
  gtk_widget_set_sensitive(button_, !newProps.disabled);
  replaceStyleClass(
      button_, appearanceClass_, appearanceClass(newProps.appearance));
  replaceStyleClass(button_, shapeClass_, shapeStyleClass(newProps.shape));
}

void ToggleButtonComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ToggleButtonComponentView::onToggled(
    GtkToggleButton* button,
    gpointer self) {
  auto* buttonView = static_cast<ToggleButtonComponentView*>(self);
  if (const auto* emitter =
          buttonView->eventEmitterAs<GtkToggleButtonEventEmitter>();
      !buttonView->settingActive_ && emitter != nullptr) {
    emitter->onActiveChange(
        {.active = gtk_toggle_button_get_active(button) != 0});
  }
}

void ToggleButtonComponentView::setActive(bool active) {
  settingActive_ = true;
  gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(button_), active);
  settingActive_ = false;
}

} // namespace rngtk::widgets
