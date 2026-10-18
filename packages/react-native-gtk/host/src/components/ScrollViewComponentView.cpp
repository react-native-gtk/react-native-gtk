#include "ScrollViewComponentView.h"

namespace rngtk {

namespace {

// React Native sends onScroll at most once per this time, at most once a
// frame by default, as on iOS.
HighResDuration scrollEventThrottle(const ScrollViewProps& props) {
  constexpr Float kFrameMs = 1000.0F / 60;
  return props.scrollEventThrottle <= kFrameMs
      ? HighResDuration::zero()
      : HighResDuration::fromDOMHighResTimeStamp(props.scrollEventThrottle);
}

} // namespace

ScrollViewComponentView::ScrollViewComponentView(RngtkView* view)
    : ComponentView(view) {
  makeViewScrollable(view_);
  setViewScrollCallback(
      view_, [this](const ScrollMetrics& metrics) { onScroll(metrics); });
}

ScrollViewComponentView::~ScrollViewComponentView() {
  setViewScrollCallback(view_, nullptr);
}

void ScrollViewComponentView::update(const ShadowView& shadowView) {
  const auto& props = static_cast<const ScrollViewProps&>(*shadowView.props);
  setViewScrollOptions(
      view_,
      ScrollOptions{
          .horizontal = props.horizontal,
          .showsHorizontalIndicator = props.showsHorizontalScrollIndicator,
          .showsVerticalIndicator = props.showsVerticalScrollIndicator});
  state_ = std::dynamic_pointer_cast<const ScrollViewShadowNode::ConcreteState>(
      shadowView.state);
  eventEmitter_ = std::dynamic_pointer_cast<const ScrollViewEventEmitter>(
      shadowView.eventEmitter);
  scrollEventThrottle_ = scrollEventThrottle(props);
}

void ScrollViewComponentView::runCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "scrollTo") {
    scrollViewTo(
        view_,
        Point{
            .x = static_cast<Float>(args[0].asDouble()),
            .y = static_cast<Float>(args[1].asDouble())},
        args[2].asBool());
  } else if (commandName == "scrollToEnd") {
    scrollViewToEnd(view_, args[0].asBool());
  } else if (commandName == "flashScrollIndicators") {
    // GTK shows its overlay scrollbars whenever the pointer moves.
  } else {
    ComponentView::runCommand(commandName, args);
  }
}

void ScrollViewComponentView::mountChild(RngtkView* child, int /*index*/) {
  setViewScrollContent(view_, GTK_WIDGET(child));
}

void ScrollViewComponentView::unmountChild(
    RngtkView* /*child*/,
    int /*index*/) {
  setViewScrollContent(view_, nullptr);
}

void ScrollViewComponentView::onScroll(const ScrollMetrics& metrics) {
  // Keeps the shadow tree's offset current, as iOS does, for layout
  // measurements of the content.
  if (state_) {
    state_->updateState(
        [contentOffset = metrics.contentOffset](const ScrollViewState& oldData)
            -> ScrollViewShadowNode::ConcreteState::SharedData {
          if (oldData.contentOffset == contentOffset) {
            return nullptr;
          }
          auto newData = oldData;
          newData.contentOffset = contentOffset;
          return std::make_shared<const ScrollViewState>(newData);
        });
  }

  const auto now = HighResTimeStamp::now();
  if (!eventEmitter_ ||
      (lastScrollEventTime_ &&
       now - *lastScrollEventTime_ <= scrollEventThrottle_)) {
    return;
  }
  lastScrollEventTime_ = now;
  ScrollEvent event;
  event.contentOffset = metrics.contentOffset;
  event.contentSize = metrics.contentSize;
  event.containerSize = metrics.containerSize;
  event.zoomScale = 1;
  event.timestamp = static_cast<Float>(now.toDOMHighResTimeStamp() / 1000);
  eventEmitter_->onScroll(event);
}

} // namespace rngtk
