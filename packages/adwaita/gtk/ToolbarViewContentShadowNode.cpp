#include "ToolbarViewContentShadowNode.h"

namespace rngtk {

const char ToolbarViewContentComponentName[] = "AdwToolbarViewContent";

void ToolbarViewContentShadowNode::adjustLayoutWithState() const {
  const auto& size = getStateData().size;
  if (size.width <= 0 || size.height <= 0) {
    return;
  }
  ensureUnsealed();
  auto style = yogaNode_.style();
  style.setDimension(
      facebook::yoga::Dimension::Width,
      facebook::yoga::StyleSizeLength::points(size.width));
  style.setDimension(
      facebook::yoga::Dimension::Height,
      facebook::yoga::StyleSizeLength::points(size.height));
  // A positive flex would make its flex basis 0 rather than that size.
  style.setFlex(facebook::yoga::FloatOptional{});
  style.setFlexGrow(facebook::yoga::FloatOptional{0});
  style.setFlexShrink(facebook::yoga::FloatOptional{0});
  yogaNode_.setStyle(style);
  yogaNode_.setDirty(true);
}

} // namespace rngtk
