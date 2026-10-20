// The GTK platform's part of the Switch shadow node that iOS uses
// (iosswitch/AppleSwitchShadowNode.h): its name and size.

#include "GtkSwitchSize.h"

#include <react/renderer/components/switch/AppleSwitchShadowNode.h>

#include <atomic>

namespace facebook::react {

extern const char AppleSwitchComponentName[] = "Switch";

namespace {

std::atomic<Size> switchSize;

} // namespace

void setGtkSwitchSize(Size size) {
  switchSize = size;
}

Size SwitchShadowNode::measureContent(
    const LayoutContext& /*layoutContext*/,
    const LayoutConstraints& /*layoutConstraints*/) const {
  return switchSize;
}

} // namespace facebook::react
