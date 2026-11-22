#include "SwitchRowComponentView.h"

#include <glog/logging.h>

namespace rngtk::adwaita {

using namespace facebook::react;

SwitchRowComponentView::SwitchRowComponentView(RngtkView* view)
    : ComponentView(view),
      row_(ADW_SWITCH_ROW(g_object_ref_sink(adw_switch_row_new()))) {
  // Its title and subtitle are the app's text, not Pango markup.
  adw_preferences_row_set_use_markup(ADW_PREFERENCES_ROW(row_), FALSE);
  g_signal_connect(row_, "notify::active", G_CALLBACK(onActiveNotify), this);
  sizedByGtk_.setContainerChild(GTK_WIDGET(row_));
}

SwitchRowComponentView::~SwitchRowComponentView() {
  g_signal_handlers_disconnect_by_data(row_, this);
  sides_.clear();
  sizedByGtk_.setContainerChild(nullptr);
  g_object_unref(row_);
}

void SwitchRowComponentView::mountChild(RngtkView* child, int index) {
  sides_.mountChild(child, index);
}

void SwitchRowComponentView::unmountChild(RngtkView* child, int /*index*/) {
  sides_.unmountChild(child);
}

void SwitchRowComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setValue") {
    setValue(args[0].asBool());
  } else {
    LOG(WARNING) << "Unsupported SwitchRow command " << commandName;
  }
}

void SwitchRowComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwSwitchRowProps&>(*props);
  adw_preferences_row_set_title(
      ADW_PREFERENCES_ROW(row_), newProps.title.c_str());
  adw_action_row_set_subtitle(ADW_ACTION_ROW(row_), newProps.subtitle.c_str());
  // As Switch's, value applies only when it changes from what was applied.
  if (!props_ || propsAs<AdwSwitchRowProps>().value != newProps.value) {
    setValue(newProps.value);
  }
  gtk_widget_set_sensitive(GTK_WIDGET(row_), !newProps.disabled);
}

void SwitchRowComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void SwitchRowComponentView::onActiveNotify(
    GObject* /*row*/,
    GParamSpec* /*property*/,
    gpointer self) {
  auto* rowView = static_cast<SwitchRowComponentView*>(self);
  if (const auto* emitter = rowView->eventEmitterAs<AdwSwitchRowEventEmitter>();
      !rowView->settingValue_ && emitter != nullptr) {
    emitter->onValueChange(
        {.value = adw_switch_row_get_active(rowView->row_) != 0});
  }
}

void SwitchRowComponentView::setValue(bool value) {
  settingValue_ = true;
  adw_switch_row_set_active(row_, value);
  settingValue_ = false;
}

} // namespace rngtk::adwaita
