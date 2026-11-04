#include "components/ButtonComponentView.h"

#include "mounting/ViewPropsConversions.h"

#include <react/renderer/core/propsConversions.h>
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

Size ButtonComponentView::naturalSize() {
  GtkWidget* widget = g_object_ref_sink(gtk_button_new());
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      widget,
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      nullptr,
      &width,
      nullptr,
      nullptr);
  gtk_widget_measure(
      widget,
      GTK_ORIENTATION_VERTICAL,
      width,
      nullptr,
      &height,
      nullptr,
      nullptr);
  g_object_unref(widget);
  return {
      .width = static_cast<Float>(width), .height = static_cast<Float>(height)};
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
  // Both, as libadwaita's AdwButtonContent lays them out: GtkButton itself has
  // one or the other.
  GtkWidget* content = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 6);
  gtk_widget_set_halign(content, GTK_ALIGN_CENTER);
  gtk_box_append(
      GTK_BOX(content), gtk_image_new_from_icon_name(props.iconName.c_str()));
  gtk_box_append(GTK_BOX(content), gtk_label_new(props.title.c_str()));
  gtk_button_set_child(button, content);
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

  replaceClass(button_, appearanceClass_, appearanceClass(newProps.appearance));
  replaceClass(button_, shapeClass_, shapeClass(newProps.shape));

  // Its own color keeps the theme's feedback, over the color.
  std::string css;
  if (newProps.color) {
    const std::string selector = kWidgetStyleSelector;
    css = selector + " { background-color: " +
        cssColor(toGdkRGBA(newProps.color, GdkRGBA{})) +
        "; background-image: none; color: white; }\n" + selector +
        ":hover { background-image: image(rgb(255 255 255 / 10%)); }\n" +
        selector + ":active { background-image: image(rgb(0 0 0 / 15%)); }\n";
  }
  setWidgetStyle(button_, css);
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
