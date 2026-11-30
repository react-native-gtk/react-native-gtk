#include <rngtk/ComponentView.h>

#include "mounting/ViewWidget.h"

#include <glog/logging.h>

namespace rngtk {

using namespace facebook::react;

ComponentView::ComponentView(RngtkView* view) : view_(view) {
  setViewContentSnapshot(
      view_, [this](GtkSnapshot* snapshot, const GskRoundedRect& paddingBox) {
        snapshotContent(snapshot, paddingBox);
      });
}

ComponentView::~ComponentView() {
  setViewContentSnapshot(view_, nullptr);
}

void ComponentView::update(
    const ShadowView& oldShadowView,
    const ShadowView& newShadowView,
    UpdateMask mask) {
  if (mask == kUpdateMaskNone) {
    return;
  }
  if ((mask & kUpdateMaskEventEmitter) != 0) {
    eventEmitter_ = newShadowView.eventEmitter;
  }
  if ((mask & kUpdateMaskProps) != 0) {
    updateProps(newShadowView.props, oldShadowView.props);
    props_ = newShadowView.props;
  }
  if ((mask & kUpdateMaskState) != 0) {
    updateState(newShadowView.state, oldShadowView.state);
  }
  if ((mask & kUpdateMaskLayoutMetrics) != 0) {
    updateLayoutMetrics(
        newShadowView.layoutMetrics, oldShadowView.layoutMetrics);
    layoutMetrics_ = newShadowView.layoutMetrics;
  }
  finalizeUpdates(mask);
}

void ComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& /*args*/) {
  // Every view's, as ref.focus() and ref.blur() send them.
  if (commandName == "focus") {
    // What describes the view is what takes the focus, as a Switch's
    // GtkSwitch does.
    GtkAccessible* element = accessibilityElement();
    gtk_widget_grab_focus(
        GTK_IS_WIDGET(element) ? GTK_WIDGET(element) : GTK_WIDGET(view_));
    return;
  }
  if (commandName == "blur") {
    blurView(view_);
    return;
  }
  LOG(WARNING) << "Unsupported command " << commandName << " on view "
               << viewTag(view_);
}

void ComponentView::mountChild(RngtkView* child, int index) {
  insertViewChild(view_, GTK_WIDGET(child), index);
}

void ComponentView::unmountChild(RngtkView* child, int /*index*/) {
  removeViewChild(GTK_WIDGET(child));
}

SharedTouchEventEmitter ComponentView::touchEventEmitterAtPoint(
    Point /*point*/) const {
  return std::dynamic_pointer_cast<const TouchEventEmitter>(eventEmitter_);
}

EventEmitter::Shared ComponentView::activationEventEmitter() const {
  return eventEmitter_;
}

GtkAccessible* ComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(view_);
}

GtkAccessibleRole ComponentView::accessibleRole() const {
  return GTK_ACCESSIBLE_ROLE_GENERIC;
}

std::string ComponentView::accessibilityText() const {
  return {};
}

} // namespace rngtk
