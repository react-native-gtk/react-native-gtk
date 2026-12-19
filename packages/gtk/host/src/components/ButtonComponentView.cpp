#include "components/ButtonComponentView.h"

#include "mounting/ViewPropsConversions.h"

#include <adwaita.h>
#include <rngtk/WidgetStyle.h>

#include <string>

namespace rngtk {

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

const char* shapeClass(GtkButtonShape shape) {
  switch (shape) {
    case GtkButtonShape::None:
      return nullptr;
    case GtkButtonShape::Pill:
      return "pill";
    case GtkButtonShape::Circular:
      return "circular";
  }
  return nullptr;
}

// Replaces the style class `applied` with `wanted`, either of which may be
// null.
void replaceClass(GtkWidget* widget, const char*& applied, const char* wanted) {
  if (applied != nullptr) {
    gtk_widget_remove_css_class(widget, applied);
  }
  if (wanted != nullptr) {
    gtk_widget_add_css_class(widget, wanted);
  }
  applied = wanted;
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

void ButtonComponentView::updateContent(const GtkButtonProps& props) {
  GtkButton* button = GTK_BUTTON(button_);
  if (props.iconName.empty()) {
    gtk_button_set_label(button, props.title.c_str());
    return;
  }
  if (props.title.empty()) {
    gtk_button_set_icon_name(button, props.iconName.c_str());
    return;
  }
  // Both, as libadwaita lays them out: GtkButton itself has one or the other.
  GtkWidget* content = adw_button_content_new();
  adw_button_content_set_icon_name(
      ADW_BUTTON_CONTENT(content), props.iconName.c_str());
  adw_button_content_set_label(
      ADW_BUTTON_CONTENT(content), props.title.c_str());
  gtk_button_set_child(button, content);
}

void ButtonComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkButtonProps&>(*props);
  if (!props_ || propsAs<GtkButtonProps>().title != newProps.title ||
      propsAs<GtkButtonProps>().iconName != newProps.iconName) {
    updateContent(newProps);
  }
  gtk_widget_set_sensitive(button_, !newProps.disabled);

  // Its own color fills it over its appearance: a suggested button with the
  // color as its accent, which libadwaita draws with its text color and its
  // feedback.
  const char* styleClass = appearanceClass(newProps.appearance);
  std::string css;
  if (newProps.color) {
    styleClass = "suggested-action";
    css = std::string(kWidgetStyleSelector) + " { --accent-bg-color: " +
        cssColor(toGdkRGBA(newProps.color, GdkRGBA{})) + "; }";
  }
  replaceClass(button_, appearanceClass_, styleClass);
  replaceClass(button_, shapeClass_, shapeClass(newProps.shape));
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

} // namespace rngtk
