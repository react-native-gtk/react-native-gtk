#include "HeaderBarShadowNode.h"

#include <react/renderer/core/LayoutConstraints.h>

#include <atomic>

namespace rngtk {

namespace {

// Set on the main thread, read on the JavaScript thread.
std::atomic<Float> defaultHeight{0};

} // namespace

void setDefaultHeaderBarHeight(Float height) {
  defaultHeight = height;
}

HeaderBarState::HeaderBarState() : height(defaultHeight) {}

const char HeaderBarComponentName[] = "AdwHeaderBar";

Size HeaderBarShadowNode::measureContent(
    const LayoutContext& /*layoutContext*/,
    const LayoutConstraints& layoutConstraints) const {
  return layoutConstraints.clamp(
      Size{
          .width = layoutConstraints.minimumSize.width,
          .height = getStateData().height});
}

} // namespace rngtk
