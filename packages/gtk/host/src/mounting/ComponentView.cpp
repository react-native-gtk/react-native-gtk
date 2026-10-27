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

ComponentView::UpdateMask ComponentView::changes(
    const ShadowView& oldShadowView,
    const ShadowView& newShadowView) {
  UpdateMask mask = kUpdateMaskNone;
  if (newShadowView.props != oldShadowView.props) {
    mask |= kUpdateMaskProps;
  }
  if (newShadowView.eventEmitter != oldShadowView.eventEmitter) {
    mask |= kUpdateMaskEventEmitter;
  }
  if (newShadowView.state != oldShadowView.state) {
    mask |= kUpdateMaskState;
  }
  if (newShadowView.layoutMetrics != oldShadowView.layoutMetrics) {
    mask |= kUpdateMaskLayoutMetrics;
  }
  return mask;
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

void ComponentView::runCommand(
    const std::string& commandName,
    const folly::dynamic& /*args*/) {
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
