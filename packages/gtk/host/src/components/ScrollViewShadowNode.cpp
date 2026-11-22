#include "components/ScrollViewShadowNode.h"

#include "app/WindowState.h"

#include <initializer_list>

namespace rngtk {

using namespace facebook::react;
namespace yoga = facebook::yoga;

const char ScrollViewComponentName[] = "ScrollView";

namespace {

// The width the first of `edges` that the style sets gives a border, as Yoga
// takes it from them, or none. Border widths are points.
Float borderWidth(
    const yoga::Style& style,
    std::initializer_list<yoga::Edge> edges) {
  for (const auto edge : edges) {
    if (style.border(edge).isDefined()) {
      return style.border(edge).value().unwrapOrDefault(0);
    }
  }
  return 0;
}

} // namespace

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
  const auto& windowState = componentDescriptor.getContextContainer()
                                ->at<std::shared_ptr<const WindowState>>(
                                    WindowState::kContextContainerKey);
  return {
      .contentOffset =
          static_cast<const ScrollViewProps&>(*props).contentOffset,
      .contentBoundingRect = {},
      .scrollbars = windowState->scrollbars()};
}

void ScrollViewShadowNode::reserveScrollbarRoom() {
  const auto& props = getConcreteProps();
  const auto& scrollbars = getStateData().scrollbars;
  const Float room = !showsScrollbar(props) ? 0
      : props.horizontal                    ? scrollbars.height
                                            : scrollbars.width;
  // The props' border, without the room a state before took, and the room
  // on the side of the scrollbar: the bottom, or the right, as the host lays
  // out left to right, where Yoga takes End before Right, Horizontal and All.
  const auto& base = props.yogaStyle;
  auto style = yogaNode_.style();
  style.setBorder(yoga::Edge::End, base.border(yoga::Edge::End));
  style.setBorder(yoga::Edge::Bottom, base.border(yoga::Edge::Bottom));
  if (room > 0) {
    const auto edge = props.horizontal ? yoga::Edge::Bottom : yoga::Edge::End;
    const auto width = props.horizontal
        ? borderWidth(
              base, {yoga::Edge::Bottom, yoga::Edge::Vertical, yoga::Edge::All})
        : borderWidth(
              base,
              {yoga::Edge::End,
               yoga::Edge::Right,
               yoga::Edge::Horizontal,
               yoga::Edge::All});
    style.setBorder(edge, yoga::StyleLength::points(width + room));
  }
  if (style != yogaNode_.style()) {
    yogaNode_.setStyle(style);
    yogaNode_.setDirty(true);
  }
}

void ScrollViewShadowNode::updateStateIfNeeded() {
  ensureUnsealed();
  auto contentBoundingRect = Rect{};
  for (const auto& childNode : getLayoutableChildNodes()) {
    contentBoundingRect.unionInPlace(childNode->getLayoutMetrics().frame);
  }
  auto state = getStateData();
  if (state.contentBoundingRect != contentBoundingRect) {
    state.contentBoundingRect = contentBoundingRect;
    setStateData(std::move(state));
  }
}

void ScrollViewShadowNode::updateScrollContentOffsetIfNeeded() {
  if (getLayoutMetrics().layoutDirection != LayoutDirection::RightToLeft) {
    return;
  }
  for (auto* layoutableNode : getLayoutableChildNodes()) {
    auto layoutMetrics = layoutableNode->getLayoutMetrics();
    if (layoutMetrics.frame.origin.x != 0) {
      layoutMetrics.frame.origin.x = 0;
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
