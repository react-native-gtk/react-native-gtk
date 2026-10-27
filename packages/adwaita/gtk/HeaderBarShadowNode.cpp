#include "HeaderBarShadowNode.h"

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

void HeaderBarShadowNode::adjustLayoutWithState() const {
  ensureUnsealed();
  auto style = yogaNode_.style();
  style.setDimension(
      facebook::yoga::Dimension::Height,
      facebook::yoga::StyleSizeLength::points(getStateData().height));
  // A positive flex would make its flex basis 0 rather than that height.
  style.setFlex(facebook::yoga::FloatOptional{});
  style.setFlexGrow(facebook::yoga::FloatOptional{0});
  style.setFlexShrink(facebook::yoga::FloatOptional{0});
  yogaNode_.setStyle(style);
  yogaNode_.setDirty(true);
}

} // namespace rngtk
