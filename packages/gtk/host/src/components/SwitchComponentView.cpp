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
  setViewNativeChildMeasured(view_, [this](int width, int height) {
    size_ = Size{
        .width = static_cast<Float>(width),
        .height = static_cast<Float>(height)};
    updateSize();
  });
}

SwitchComponentView::~SwitchComponentView() {
  g_signal_handlers_disconnect_by_data(switch_, this);
  setViewNativeChildMeasured(view_, nullptr);
  setViewNativeChild(view_, nullptr);
}

void SwitchComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ =
      std::static_pointer_cast<const GtkSwitchShadowNode::ConcreteState>(state);
  updateSize();
}

void SwitchComponentView::updateSize() {
  if (state_ && size_ && state_->getData().size != *size_) {
    // As React Native lays the view out again, the commit mounts in a later
    // frame: GTK measured it as it allocated the view.
    state_->updateState(GtkSwitchState{*size_});
  }
}

void SwitchComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const SwitchProps&>(*props);
  // As on iOS, value applies only when it changes from what was applied.
  if (!props_ || propsAs<SwitchProps>().value != newProps.value) {
    setValue(newProps.value);
  }
  gtk_widget_set_sensitive(switch_, !newProps.disabled);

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
  rule("", "background", newProps.tintColor);
  rule(":checked", "background", newProps.onTintColor);
  rule(" > slider", "background", newProps.thumbTintColor);
  setWidgetStyle(switch_, css);
}

GtkAccessible* SwitchComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(switch_);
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
  if (const auto* emitter = eventEmitterAs<SwitchEventEmitter>();
      !settingValue_ && emitter != nullptr) {
    emitter->onChange(
        {.value = gtk_switch_get_active(GTK_SWITCH(switch_)) != 0,
         .target = viewTag(view_)});
  }
}

void SwitchComponentView::setValue(bool value) {
  settingValue_ = true;
  gtk_switch_set_active(GTK_SWITCH(switch_), value);
  settingValue_ = false;
}

} // namespace rngtk
