#include "GtkSwitchShadowNode.h"

#include <atomic>

namespace facebook::react {

extern const char GtkSwitchComponentName[] = "Switch";

namespace {

// Set on the main thread, read on the JavaScript thread.
std::atomic<Size> defaultSize;

} // namespace

void setDefaultGtkSwitchSize(Size size) {
  defaultSize = size;
}

GtkSwitchState::GtkSwitchState() : size(defaultSize) {}

Size GtkSwitchShadowNode::measureContent(
    const LayoutContext& /*layoutContext*/,
    const LayoutConstraints& /*layoutConstraints*/) const {
  return getStateData().size;
}

} // namespace facebook::react
