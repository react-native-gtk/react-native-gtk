#include "ToggleGroupComponentView.h"

#include <glog/logging.h>

#include <algorithm>
#include <vector>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

bool sameToggles(
    const std::vector<AdwToggleGroupTogglesStruct>& a,
    const std::vector<AdwToggleGroupTogglesStruct>& b) {
  return std::ranges::equal(a, b, [](const auto& x, const auto& y) {
    return x.name == y.name && x.label == y.label &&
        x.iconName == y.iconName && x.tooltip == y.tooltip &&
        x.disabled == y.disabled;
  });
}

const char* nullIfEmpty(const std::string& value) {
  return value.empty() ? nullptr : value.c_str();
}

void setClass(GtkWidget* widget, const char* name, bool set) {
  if (set) {
    gtk_widget_add_css_class(widget, name);
  } else {
    gtk_widget_remove_css_class(widget, name);
  }
}

} // namespace

ToggleGroupComponentView::ToggleGroupComponentView(RngtkView* view)
    : ComponentView(view),
      group_(ADW_TOGGLE_GROUP(adw_toggle_group_new())) {
  g_signal_connect(
      group_, "notify::active", G_CALLBACK(onActiveChanged), this);
  setViewNativeChild(view_, GTK_WIDGET(group_));
}

ToggleGroupComponentView::~ToggleGroupComponentView() {
  g_signal_handlers_disconnect_by_data(group_, this);
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* ToggleGroupComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(group_);
}

void ToggleGroupComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "setActive") {
    active_ = args[0].asString();
    showActive();
  } else {
    LOG(WARNING) << "Unsupported ToggleGroup command " << commandName;
  }
}

void ToggleGroupComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwToggleGroupProps&>(*props);
  if (!props_ ||
      !sameToggles(propsAs<AdwToggleGroupProps>().toggles, newProps.toggles)) {
    updateToggles(newProps);
  }
  adw_toggle_group_set_homogeneous(group_, newProps.homogeneous);
  adw_toggle_group_set_can_shrink(group_, newProps.canShrink);
  gtk_orientable_set_orientation(
      GTK_ORIENTABLE(group_),
      newProps.orientation == AdwToggleGroupOrientation::Vertical
          ? GTK_ORIENTATION_VERTICAL
          : GTK_ORIENTATION_HORIZONTAL);
  setClass(GTK_WIDGET(group_), "flat", newProps.flat);
  setClass(GTK_WIDGET(group_), "round", newProps.round);
  active_ = newProps.active;
  showActive();
}

void ToggleGroupComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ToggleGroupComponentView::updateToggles(
    const AdwToggleGroupProps& props) {
  changing_ = true;
  adw_toggle_group_remove_all(group_);
  for (const auto& toggle : props.toggles) {
    AdwToggle* adwToggle = adw_toggle_new();
    adw_toggle_set_name(adwToggle, toggle.name.c_str());
    adw_toggle_set_label(adwToggle, nullIfEmpty(toggle.label));
    adw_toggle_set_icon_name(adwToggle, nullIfEmpty(toggle.iconName));
    adw_toggle_set_tooltip(adwToggle, toggle.tooltip.c_str());
    adw_toggle_set_enabled(adwToggle, !toggle.disabled);
    // The group takes the floating reference.
    adw_toggle_group_add(group_, adwToggle);
  }
  changing_ = false;
}

void ToggleGroupComponentView::showActive() {
  changing_ = true;
  if (!active_.empty() &&
      adw_toggle_group_get_toggle_by_name(group_, active_.c_str()) !=
          nullptr) {
    adw_toggle_group_set_active_name(group_, active_.c_str());
  } else {
    adw_toggle_group_set_active(group_, GTK_INVALID_LIST_POSITION);
  }
  changing_ = false;
}

void ToggleGroupComponentView::onActiveChanged(
    GObject* /*group*/,
    GParamSpec* /*property*/,
    gpointer self) {
  auto* toggleGroup = static_cast<ToggleGroupComponentView*>(self);
  const char* name = adw_toggle_group_get_active_name(toggleGroup->group_);
  if (toggleGroup->changing_ || name == nullptr ||
      name == toggleGroup->active_) {
    return;
  }
  if (const auto* emitter =
          toggleGroup->eventEmitterAs<AdwToggleGroupEventEmitter>()) {
    emitter->onActiveChange({.name = name});
  }
}

} // namespace rngtk::adwaita
