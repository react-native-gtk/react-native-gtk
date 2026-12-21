#include "ButtonComponentView.h"

#include "ButtonLook.h"

#include <rngtk/WidgetStyle.h>

#include <string>

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

void onButtonClicked(GtkButton* /*button*/, gpointer data) {
  static_cast<ButtonComponentView*>(data)->onClicked();
}

const char* appearanceClass(GtkButtonAppearance appearance) {
  switch (appearance) {
    case GtkButtonAppearance::None:
      return nullptr;
    case GtkButtonAppearance::Suggested:
      return "suggested-action";
    case GtkButtonAppearance::Destructive:
      return "destructive-action";
    case GtkButtonAppearance::Flat:
      return "flat";
  }
  return nullptr;
}

} // namespace

ButtonComponentView::ButtonComponentView(RngtkView* view)
    : ComponentView(view), button_(gtk_button_new()) {
  g_signal_connect(button_, "clicked", G_CALLBACK(onButtonClicked), this);
  setViewNativeChild(view_, button_);
}

ButtonComponentView::~ButtonComponentView() {
  g_signal_handlers_disconnect_by_data(button_, this);
  setViewNativeChild(view_, nullptr);
}

void ButtonComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ButtonComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkButtonProps&>(*props);
  if (!props_ || propsAs<GtkButtonProps>().title != newProps.title ||
      propsAs<GtkButtonProps>().iconName != newProps.iconName) {
    setButtonContent(GTK_BUTTON(button_), newProps.title, newProps.iconName);
  }
  gtk_widget_set_sensitive(button_, !newProps.disabled);

  // Its own color fills it over its appearance: a suggested button with the
  // color as its accent, which libadwaita draws with its text color and its
  // feedback.
  const char* styleClass = appearanceClass(newProps.appearance);
  std::string css;
  if (newProps.color) {
    styleClass = "suggested-action";
    css = std::string(kWidgetStyleSelector) +
        " { --accent-bg-color: " + cssColor(newProps.color) + "; }";
  }
  replaceStyleClass(button_, appearanceClass_, styleClass);
  replaceStyleClass(button_, shapeClass_, shapeStyleClass(newProps.shape));
  setWidgetStyle(button_, css);
}

GtkAccessible* ButtonComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(button_);
}

void ButtonComponentView::onClicked() {
  if (const auto* emitter = eventEmitterAs<GtkButtonEventEmitter>()) {
    emitter->onPress({});
  }
}

} // namespace rngtk::widgets
