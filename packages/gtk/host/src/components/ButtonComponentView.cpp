#include "components/ButtonComponentView.h"

#include "mounting/ViewPropsConversions.h"

#include <react/renderer/core/propsConversions.h>
#include <rngtk/ThemeColors.h>
#include <rngtk/WidgetStyle.h>

namespace rngtk {

using namespace facebook::react;

const char ButtonComponentName[] = "GtkButton";

namespace {

void onButtonClicked(GtkButton* /*button*/, gpointer data) {
  static_cast<ButtonComponentView*>(data)->onClicked();
}

const char* appearanceClass(const std::string& appearance) {
  if (appearance == "suggested") {
    return "suggested-action";
  }
  if (appearance == "destructive") {
    return "destructive-action";
  }
  if (appearance == "flat") {
    return "flat";
  }
  return nullptr;
}

const char* shapeClass(const std::string& shape) {
  if (shape == "pill") {
    return "pill";
  }
  if (shape == "circular") {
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

ButtonProps::ButtonProps(
    const PropsParserContext& context,
    const ButtonProps& sourceProps,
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
      appearance(convertRawProp(
          context,
          rawProps,
          "appearance",
          sourceProps.appearance,
          std::string{})),
      shape(convertRawProp(
          context,
          rawProps,
          "shape",
          sourceProps.shape,
          std::string{})),
      color(convertRawProp(
          context,
          rawProps,
          "color",
          sourceProps.color,
          SharedColor{})),
      disabled(convertRawProp(
          context,
          rawProps,
          "disabled",
          sourceProps.disabled,
          false)) {}

void ButtonEventEmitter::onPress() const {
  dispatchEvent("press");
}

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

void ButtonComponentView::updateContent(const ButtonProps& props) {
  GtkButton* button = GTK_BUTTON(button_);
  if (props.iconName.empty()) {
    gtk_button_set_label(button, props.title.c_str());
    return;
  }
  if (props.title.empty()) {
    gtk_button_set_icon_name(button, props.iconName.c_str());
    return;
  }
  // Both, as the theme lays them out: GtkButton itself has one or the other.
  gtk_button_set_child(
      button,
      currentTheme().createButtonContent(
          props.iconName.c_str(), props.title.c_str()));
}

void ButtonComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const ButtonProps&>(*props);
  if (!props_ || propsAs<ButtonProps>().title != newProps.title ||
      propsAs<ButtonProps>().iconName != newProps.iconName) {
    updateContent(newProps);
  }
  gtk_widget_set_sensitive(button_, !newProps.disabled);

  // Its own color fills it, as the theme does, over its appearance.
  Theme::ButtonFill fill{
      .styleClass = appearanceClass(newProps.appearance), .css = {}};
  if (newProps.color) {
    fill = currentTheme().buttonFill(
        toGdkRGBA(newProps.color, GdkRGBA{}), currentThemeVariant());
  }
  replaceClass(button_, appearanceClass_, fill.styleClass);
  replaceClass(button_, shapeClass_, shapeClass(newProps.shape));
  setWidgetStyle(button_, fill.css);
}

GtkAccessible* ButtonComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(button_);
}

void ButtonComponentView::onClicked() {
  if (const auto* emitter = eventEmitterAs<ButtonEventEmitter>()) {
    emitter->onPress();
  }
}

} // namespace rngtk
