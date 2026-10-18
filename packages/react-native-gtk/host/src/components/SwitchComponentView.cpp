#include "components/SwitchComponentView.h"

#include "mounting/ViewPropsConversions.h"
#include "mounting/WidgetStyle.h"

#include <glog/logging.h>

namespace rngtk {

namespace {

void onActiveNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer data) {
  static_cast<SwitchComponentView*>(data)->onToggled();
}

} // namespace

Size SwitchComponentView::naturalSize() {
  GtkWidget* widget = g_object_ref_sink(gtk_switch_new());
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

SwitchComponentView::SwitchComponentView(RngtkView* view)
    : ComponentView(view), switch_(gtk_switch_new()) {
  g_signal_connect(switch_, "notify::active", G_CALLBACK(onActiveNotify), this);
  setViewNativeChild(view_, switch_);
}

SwitchComponentView::~SwitchComponentView() {
  g_signal_handlers_disconnect_by_data(switch_, this);
  setViewNativeChild(view_, nullptr);
}

void SwitchComponentView::update(const ShadowView& shadowView) {
  tag_ = shadowView.tag;
  eventEmitter_ = std::dynamic_pointer_cast<const SwitchEventEmitter>(
      shadowView.eventEmitter);
  const auto props =
      std::dynamic_pointer_cast<const SwitchProps>(shadowView.props);
  if (!props) {
    return;
  }
  if (value_ != props->value) {
    value_ = props->value;
    setValue(props->value);
  }
  gtk_widget_set_sensitive(switch_, !props->disabled);

  // The colors iOS's props name: onTintColor for the track when on,
  // tintColor when off, and thumbTintColor.
  std::string css;
  const auto rule = [&css](
                        const char* selector,
                        const char* property,
                        const SharedColor& color) {
    if (color) {
      css += std::string(kWidgetStyleSelector) + selector + " { " + property +
          ": " + cssColor(toGdkRGBA(color, GdkRGBA{})) + "; }\n";
    }
  };
  rule("", "background", props->tintColor);
  rule(":checked", "background", props->onTintColor);
  rule(" > slider", "background", props->thumbTintColor);
  setWidgetStyle(switch_, css);
}

void SwitchComponentView::runCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setValue") {
    setValue(args[0].asBool());
  } else {
    LOG(WARNING) << "Unsupported Switch command " << commandName;
  }
}

void SwitchComponentView::onToggled() {
  if (!settingValue_ && eventEmitter_) {
    eventEmitter_->onChange(
        {.value = gtk_switch_get_active(GTK_SWITCH(switch_)) != 0,
         .target = tag_});
  }
}

void SwitchComponentView::setValue(bool value) {
  settingValue_ = true;
  gtk_switch_set_active(GTK_SWITCH(switch_), value);
  settingValue_ = false;
}

} // namespace rngtk
