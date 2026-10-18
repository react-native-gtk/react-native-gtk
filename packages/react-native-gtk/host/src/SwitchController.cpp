#include "SwitchController.h"

#include "WidgetStyle.h"

#include <glog/logging.h>

namespace rngtk {

namespace {

void onActiveNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer data) {
  static_cast<SwitchController*>(data)->onToggled();
}

} // namespace

SwitchController::SwitchController(RngtkView* view)
    : view_(view), switch_(gtk_switch_new()) {
  g_signal_connect(switch_, "notify::active", G_CALLBACK(onActiveNotify), this);
  setViewNativeChild(view_, switch_);
}

SwitchController::~SwitchController() {
  g_signal_handlers_disconnect_by_data(switch_, this);
  setViewNativeChild(view_, nullptr);
}

void SwitchController::update(const ShadowView& shadowView) {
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

void SwitchController::runCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setValue") {
    setValue(args[0].asBool());
  } else {
    LOG(WARNING) << "Unsupported Switch command " << commandName;
  }
}

void SwitchController::onToggled() {
  if (!settingValue_ && eventEmitter_) {
    eventEmitter_->onChange(
        {.value = gtk_switch_get_active(GTK_SWITCH(switch_)) != 0,
         .target = tag_});
  }
}

void SwitchController::setValue(bool value) {
  settingValue_ = true;
  gtk_switch_set_active(GTK_SWITCH(switch_), value);
  settingValue_ = false;
}

} // namespace rngtk
