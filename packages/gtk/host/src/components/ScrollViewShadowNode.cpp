#include "components/ScrollViewShadowNode.h"

#include "app/DesktopSettings.h"

#include <algorithm>

namespace rngtk {

using namespace facebook::react;
namespace yoga = facebook::yoga;

const char ScrollViewComponentName[] = "ScrollView";

bool showsScrollbar(const ScrollViewProps& props) {
  return props.scrollEnabled &&
      (props.horizontal ? props.showsHorizontalScrollIndicator
                        : props.showsVerticalScrollIndicator);
}

ScrollViewShadowNode::ScrollViewShadowNode(
    const ShadowNodeFragment& fragment,
    const ShadowNodeFamily::Shared& family,
    ShadowNodeTraits traits)
    : ConcreteViewShadowNode(fragment, family, traits) {
  reserveScrollbarRoom();
}

ScrollViewShadowNode::ScrollViewShadowNode(
    const ShadowNode& sourceShadowNode,
    const ShadowNodeFragment& fragment)
    : ConcreteViewShadowNode(sourceShadowNode, fragment) {
  reserveScrollbarRoom();
}

ScrollViewState ScrollViewShadowNode::initialStateData(
    const Props::Shared& props,
    const ShadowNodeFamily::Shared& /*family*/,
    const ComponentDescriptor& componentDescriptor) {
  // The desktop's, so it lays out with them from the start.
  const auto& contextContainer = componentDescriptor.getContextContainer();
  const auto& desktopSettings =
      contextContainer->at<std::shared_ptr<const DesktopSettings>>(
          DesktopSettings::kContextContainerKey);
  return {
      .contentOffset =
          static_cast<const ScrollViewProps&>(*props).contentOffset,
      .contentBoundingRect = {},
      .scrollbars = desktopSettings->scrollbars(),
      .appLayout = contextContainer->at<I18nUtil::Layout>(
          I18nUtil::Layout::kContextContainerKey)};
}

void ScrollViewShadowNode::reserveScrollbarRoom() {
  const auto& props = getConcreteProps();
  const auto& scrollbars = getStateData().scrollbars;
  const Float room = !showsScrollbar(props) ? 0
      : props.horizontal                    ? scrollbars.height
                                            : scrollbars.width;
  const auto& base = props.yogaStyle;
  const auto& appLayout = getStateData().appLayout;
  auto style = yogaNode_.style();
  // The props' border, without the room a state before took.
  for (const auto edge :
       {yoga::Edge::Left,
        yoga::Edge::Right,
        yoga::Edge::Start,
        yoga::Edge::End,
        yoga::Edge::Bottom}) {
    style.setBorder(edge, base.border(edge));
  }
  if (appLayout.isRTL && appLayout.doLeftAndRightSwapInRTL) {
    // As React Native swaps it before it lays out (swapStyleLeftAndRight),
    // where the right would replace the end, and the room in it.
    const auto swap = [&style](yoga::Edge from, yoga::Edge to) {
      if (style.border(from).isDefined()) {
        style.setBorder(to, style.border(from));
        style.setBorder(from, yoga::StyleLength::undefined());
      }
    };
    swap(yoga::Edge::Left, yoga::Edge::Start);
    swap(yoga::Edge::Right, yoga::Edge::End);
  }
  // The room on the side of the scrollbar: the bottom, or the end.
  if (room > 0) {
    const auto edge = props.horizontal ? yoga::Edge::Bottom : yoga::Edge::End;
    const auto axis = props.horizontal ? yoga::FlexDirection::Column
                                       : yoga::FlexDirection::Row;
    // As the ScrollView's style says, or the app.
    const auto direction = base.direction() != yoga::Direction::Inherit
        ? base.direction()
        : appLayout.isRTL ? yoga::Direction::RTL
                          : yoga::Direction::LTR;
    const Float width = style.computeInlineEndBorder(axis, direction);
    style.setBorder(edge, yoga::StyleLength::points(width + room));
  }
  if (style != yogaNode_.style()) {
    yogaNode_.setStyle(style);
    yogaNode_.setDirty(true);
  }
}

void ScrollViewShadowNode::updateStateIfNeeded() {
  ensureUnsealed();
  const auto children = getLayoutableChildNodes();
  // From inside the border and the scrollbar's room, where the scrolled window
  // shows the content.
  const auto& border = getLayoutMetrics().borderWidth;
  const Point origin{.x = border.left, .y = border.top};
  auto contentBoundingRect = Rect{};
  if (getLayoutMetrics().layoutDirection == LayoutDirection::RightToLeft &&
      !children.empty()) {
    // Where content that fits is, at the right, rather than from the left.
    contentBoundingRect.origin.x =
        children.front()->getLayoutMetrics().frame.origin.x - origin.x;
  }
  for (const auto& childNode : children) {
    auto frame = childNode->getLayoutMetrics().frame;
    frame.origin -= origin;
    contentBoundingRect.unionInPlace(frame);
  }
  auto state = getStateData();
  if (state.contentBoundingRect != contentBoundingRect) {
    state.contentBoundingRect = contentBoundingRect;
    setStateData(std::move(state));
  }
}

void ScrollViewShadowNode::updateScrollContentOffsetIfNeeded() {
  const auto& scrollViewMetrics = getLayoutMetrics();
  if (scrollViewMetrics.layoutDirection != LayoutDirection::RightToLeft) {
    return;
  }
  const auto& border = scrollViewMetrics.borderWidth;
  const Float width =
      scrollViewMetrics.frame.size.width - border.left - border.right;
  for (auto* layoutableNode : getLayoutableChildNodes()) {
    auto layoutMetrics = layoutableNode->getLayoutMetrics();
    const Float x = border.left +
        std::max<Float>(0, width - layoutMetrics.frame.size.width);
    if (layoutMetrics.frame.origin.x != x) {
      layoutMetrics.frame.origin.x = x;
      layoutableNode->setLayoutMetrics(layoutMetrics);
    }
  }
}

void ScrollViewShadowNode::layout(LayoutContext layoutContext) {
  ConcreteViewShadowNode::layout(layoutContext);
  updateScrollContentOffsetIfNeeded();
  updateStateIfNeeded();
}

Point ScrollViewShadowNode::getContentOriginOffset(
    bool includeTransform) const {
  const auto& contentOffset = getStateData().contentOffset;
  const auto transform =
      includeTransform ? getTransform() : Transform::Identity();
  const auto result = transform *
      Vector{.x = -contentOffset.x, .y = -contentOffset.y, .z = 0, .w = 1};
  return {.x = result.x, .y = result.y};
}

} // namespace rngtk
