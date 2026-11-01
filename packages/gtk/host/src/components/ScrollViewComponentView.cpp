#include "components/ScrollViewComponentView.h"

#include "mounting/ViewWidget.h"

#include <algorithm>
#include <cmath>

namespace rngtk {

using namespace facebook::react;

namespace {

constexpr gint64 kScrollAnimationDurationUs = 250'000;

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
    : ComponentView(view),
      scrolledWindow_(GTK_SCROLLED_WINDOW(gtk_scrolled_window_new())),
      viewport_(GTK_VIEWPORT(gtk_viewport_new(nullptr, nullptr))) {
  gtk_scrolled_window_set_child(scrolledWindow_, GTK_WIDGET(viewport_));
  // At the content's size, its natural size: it asks for no minimum, so a
  // scrolled window that does not scroll does not grow to it.
  gtk_scrollable_set_hscroll_policy(
      GTK_SCROLLABLE(viewport_), GTK_SCROLL_NATURAL);
  gtk_scrollable_set_vscroll_policy(
      GTK_SCROLLABLE(viewport_), GTK_SCROLL_NATURAL);
  // Its keys, which no scrollbar policy stops, as it stops all else.
  g_signal_connect(
      scrolledWindow_,
      "scroll-child",
      G_CALLBACK(
          +[](GtkScrolledWindow* /*scrolledWindow*/,
              GtkScrollType /*scroll*/,
              gboolean /*horizontal*/,
              gpointer componentView) -> gboolean {
            return !static_cast<ScrollViewComponentView*>(componentView)
                        ->scrollEnabled_;
          }),
      this);
  setViewNativeChild(view_, GTK_WIDGET(scrolledWindow_));
  for (GtkAdjustment* adjustment :
       {gtk_scrolled_window_get_hadjustment(scrolledWindow_),
        gtk_scrolled_window_get_vadjustment(scrolledWindow_)}) {
    g_signal_connect(
        adjustment,
        "value-changed",
        G_CALLBACK(onAdjustmentValueChanged),
        this);
  }
}

ScrollViewComponentView::~ScrollViewComponentView() {
  stopScrollAnimation();
  clearFirstVisibleView();
  g_signal_handlers_disconnect_by_data(scrolledWindow_, this);
  g_signal_handlers_disconnect_by_data(
      gtk_scrolled_window_get_hadjustment(scrolledWindow_), this);
  g_signal_handlers_disconnect_by_data(
      gtk_scrolled_window_get_vadjustment(scrolledWindow_), this);
  setViewNativeChild(view_, nullptr);
}

void ScrollViewComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& oldProps) {
  const auto& newProps = static_cast<const ScrollViewProps&>(*props);
  const auto* previousProps =
      static_cast<const ScrollViewProps*>(oldProps.get());
  scrollEnabled_ = newProps.scrollEnabled;
  if (previousProps == nullptr
          ? newProps.contentOffset != Point{}
          : newProps.contentOffset != previousProps->contentOffset) {
    pendingContentOffset_ = newProps.contentOffset;
  }
  horizontal_ = newProps.horizontal;
  // EXTERNAL hides the scrollbar, and the user still scrolls. NEVER leaves
  // their scrolling to the view's parents; scrollTo and contentOffset still
  // place the content.
  const auto policy = [this](bool scrolls, bool showsIndicator) {
    if (!scrollEnabled_) {
      return GTK_POLICY_NEVER;
    }
    return scrolls && showsIndicator ? GTK_POLICY_AUTOMATIC
                                     : GTK_POLICY_EXTERNAL;
  };
  gtk_scrolled_window_set_policy(
      scrolledWindow_,
      policy(newProps.horizontal, newProps.showsHorizontalScrollIndicator),
      policy(!newProps.horizontal, newProps.showsVerticalScrollIndicator));
  scrollEventThrottle_ = scrollEventThrottle(newProps);
}

void ScrollViewComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ = std::static_pointer_cast<const ScrollViewShadowNode::ConcreteState>(
      state);
}

void ScrollViewComponentView::finalizeUpdates(UpdateMask /*updateMask*/) {
  applyPendingContentOffset();
}

void ScrollViewComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "scrollTo") {
    scrollTo(
        Point{
            .x = static_cast<Float>(args[0].asDouble()),
            .y = static_cast<Float>(args[1].asDouble())},
        args[2].asBool());
  } else if (commandName == "scrollToEnd") {
    scrollToEnd(args[0].asBool());
  } else if (commandName == "flashScrollIndicators") {
    // GTK shows its overlay scrollbars whenever the pointer moves.
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void ScrollViewComponentView::mountChild(RngtkView* child, int /*index*/) {
  // At its frame's size from the content's top left, as React Native lays it
  // out: the viewport would stretch it to its own size.
  gtk_widget_set_halign(GTK_WIDGET(child), GTK_ALIGN_START);
  gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_START);
  setViewHasNoMinimumSize(child, true);
  gtk_viewport_set_child(viewport_, GTK_WIDGET(child));
  contentView_ = GTK_WIDGET(child);
}

void ScrollViewComponentView::unmountChild(RngtkView* child, int /*index*/) {
  contentView_ = nullptr;
  gtk_viewport_set_child(viewport_, nullptr);
  setViewHasNoMinimumSize(child, false);
  gtk_widget_set_halign(GTK_WIDGET(child), GTK_ALIGN_FILL);
  gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_FILL);
}

Point ScrollViewComponentView::contentOffset() const {
  return Point{
      .x = static_cast<Float>(gtk_adjustment_get_value(
          gtk_scrolled_window_get_hadjustment(scrolledWindow_))),
      .y = static_cast<Float>(gtk_adjustment_get_value(
          gtk_scrolled_window_get_vadjustment(scrolledWindow_)))};
}

Size ScrollViewComponentView::contentSize() const {
  if (state_) {
    return state_->getData().contentBoundingRect.size;
  }
  return Size{
      .width = static_cast<Float>(gtk_adjustment_get_upper(
          gtk_scrolled_window_get_hadjustment(scrolledWindow_))),
      .height = static_cast<Float>(gtk_adjustment_get_upper(
          gtk_scrolled_window_get_vadjustment(scrolledWindow_)))};
}

Point ScrollViewComponentView::endOffset() const {
  const auto content = contentSize();
  const auto& frame = layoutMetrics_.frame.size;
  return Point{
      .x = std::max<Float>(0, content.width - frame.width),
      .y = std::max<Float>(0, content.height - frame.height)};
}

void ScrollViewComponentView::scrollTo(Point offset, bool animated) {
  stopScrollAnimation();
  gboolean animationsEnabled = TRUE;
  g_object_get(
      gtk_widget_get_settings(GTK_WIDGET(scrolledWindow_)),
      "gtk-enable-animations",
      &animationsEnabled,
      nullptr);
  GdkFrameClock* frameClock =
      gtk_widget_get_frame_clock(GTK_WIDGET(scrolledWindow_));
  if (!animated || !animationsEnabled || frameClock == nullptr) {
    scrollWithinContent(offset);
    return;
  }
  const auto current = contentOffset();
  scrollWithinContent(current);
  const auto end = endOffset();
  animationFrom_ = {current.x, current.y};
  animationTo_ = {
      std::clamp<Float>(offset.x, 0, end.x),
      std::clamp<Float>(offset.y, 0, end.y)};
  animationStartTime_ = gdk_frame_clock_get_frame_time(frameClock);
  animationTickId_ = gtk_widget_add_tick_callback(
      GTK_WIDGET(scrolledWindow_), onScrollAnimationTick, this, nullptr);
}

void ScrollViewComponentView::scrollToEnd(bool animated) {
  auto offset = contentOffset();
  const auto end = endOffset();
  (horizontal_ ? offset.x : offset.y) = horizontal_ ? end.x : end.y;
  scrollTo(offset, animated);
}

void ScrollViewComponentView::stopScrollAnimation() {
  if (animationTickId_ != 0) {
    gtk_widget_remove_tick_callback(
        GTK_WIDGET(scrolledWindow_), animationTickId_);
    animationTickId_ = 0;
  }
}

void ScrollViewComponentView::scrollWithinContent(Point offset) {
  const auto content = contentSize();
  const auto& frame = layoutMetrics_.frame.size;
  const auto configure =
      [](GtkAdjustment* adjustment, Float value, Float upper, Float page) {
        gtk_adjustment_configure(
            adjustment,
            value,
            0,
            std::max(upper, page),
            gtk_adjustment_get_step_increment(adjustment),
            gtk_adjustment_get_page_increment(adjustment),
            page);
      };
  configure(
      gtk_scrolled_window_get_hadjustment(scrolledWindow_),
      offset.x,
      content.width,
      frame.width);
  configure(
      gtk_scrolled_window_get_vadjustment(scrolledWindow_),
      offset.y,
      content.height,
      frame.height);
}

void ScrollViewComponentView::applyPendingContentOffset() {
  if (!pendingContentOffset_ || !state_) {
    return;
  }
  const auto offset = *pendingContentOffset_;
  scrollWithinContent(offset);
  const auto current = contentOffset();
  if (current.x == offset.x && current.y == offset.y) {
    pendingContentOffset_.reset();
  }
}

void ScrollViewComponentView::onAdjustmentValueChanged(
    GtkAdjustment* /*adjustment*/,
    gpointer componentView) {
  auto* self = static_cast<ScrollViewComponentView*>(componentView);
  // What moved it was the user, or the content's end coming closer, unless the
  // animation did: the animation ends there.
  if (!self->isAnimationStep_) {
    self->stopScrollAnimation();
  }
  self->onScroll();
}

gboolean ScrollViewComponentView::onScrollAnimationTick(
    GtkWidget* /*widget*/,
    GdkFrameClock* frameClock,
    gpointer componentView) {
  auto* self = static_cast<ScrollViewComponentView*>(componentView);
  const double progress = std::min(
      1.0,
      static_cast<double>(
          gdk_frame_clock_get_frame_time(frameClock) -
          self->animationStartTime_) /
          kScrollAnimationDurationUs);
  // Ease out: fast at first, settling on the target.
  const double eased = 1 - std::pow(1 - progress, 3);
  const auto& from = self->animationFrom_;
  const auto& to = self->animationTo_;
  self->isAnimationStep_ = true;
  gtk_adjustment_set_value(
      gtk_scrolled_window_get_hadjustment(self->scrolledWindow_),
      from.x + (to.x - from.x) * eased);
  gtk_adjustment_set_value(
      gtk_scrolled_window_get_vadjustment(self->scrolledWindow_),
      from.y + (to.y - from.y) * eased);
  self->isAnimationStep_ = false;
  if (progress >= 1) {
    self->animationTickId_ = 0;
    return G_SOURCE_REMOVE;
  }
  return G_SOURCE_CONTINUE;
}

void ScrollViewComponentView::onScroll() {
  const auto offset = contentOffset();
  // Keeps the shadow tree's offset current, as iOS does, for layout
  // measurements of the content.
  if (state_) {
    state_->updateState(
        [contentOffset = offset](const ScrollViewState& oldData)
            -> ScrollViewShadowNode::ConcreteState::SharedData {
          if (oldData.contentOffset == contentOffset) {
            return nullptr;
          }
          auto newData = oldData;
          newData.contentOffset = contentOffset;
          return std::make_shared<const ScrollViewState>(newData);
        });
  }

  const auto* emitter = eventEmitterAs<ScrollViewEventEmitter>();
  const auto now = HighResTimeStamp::now();
  if (emitter == nullptr ||
      (lastScrollEventTime_ &&
       now - *lastScrollEventTime_ <= scrollEventThrottle_)) {
    return;
  }
  lastScrollEventTime_ = now;
  GtkAdjustment* horizontal =
      gtk_scrolled_window_get_hadjustment(scrolledWindow_);
  GtkAdjustment* vertical =
      gtk_scrolled_window_get_vadjustment(scrolledWindow_);
  ScrollEvent event;
  event.contentOffset = offset;
  event.contentSize = contentSize();
  event.containerSize = {
      .width = static_cast<Float>(gtk_adjustment_get_page_size(horizontal)),
      .height = static_cast<Float>(gtk_adjustment_get_page_size(vertical))};
  event.zoomScale = 1;
  event.timestamp = static_cast<Float>(now.toDOMHighResTimeStamp() / 1000);
  emitter->onScroll(event);
}

void ScrollViewComponentView::clearFirstVisibleView() {
  g_clear_object(&firstVisibleView_);
}

void ScrollViewComponentView::mountingTransactionWillMount(
    const MountingTransaction& /*transaction*/) {
  clearFirstVisibleView();
  if (!props_ || contentView_ == nullptr) {
    return;
  }
  const auto& position =
      propsAs<ScrollViewProps>().maintainVisibleContentPosition;
  if (!position) {
    return;
  }
  // The first view at least partly visible, from the first that counts, or the
  // last, as iOS finds it.
  const auto offset = contentOffset();
  int index = 0;
  for (GtkWidget* child = gtk_widget_get_first_child(contentView_);
       child != nullptr;
       child = gtk_widget_get_next_sibling(child), ++index) {
    if (index < position->minIndexForVisible) {
      continue;
    }
    const auto frame = viewFrame(RNGTK_VIEW(child));
    const bool isVisible = horizontal_
        ? frame.origin.x + frame.size.width > offset.x
        : frame.origin.y + frame.size.height > offset.y;
    if (isVisible || gtk_widget_get_next_sibling(child) == nullptr) {
      firstVisibleView_ = GTK_WIDGET(g_object_ref(child));
      firstVisibleFrame_ = frame;
      return;
    }
  }
}

void ScrollViewComponentView::mountingTransactionDidMount(
    const MountingTransaction& /*transaction*/) {
  // Unless React removed it.
  if (firstVisibleView_ == nullptr ||
      gtk_widget_get_parent(firstVisibleView_) != contentView_) {
    clearFirstVisibleView();
    return;
  }
  const auto frame = viewFrame(RNGTK_VIEW(firstVisibleView_));
  clearFirstVisibleView();
  const Float delta = horizontal_
      ? frame.origin.x - firstVisibleFrame_.origin.x
      : frame.origin.y - firstVisibleFrame_.origin.y;
  if (std::abs(delta) <= 0.5F) {
    return;
  }
  auto offset = contentOffset();
  const Float start = horizontal_ ? offset.x : offset.y;
  (horizontal_ ? offset.x : offset.y) = start + delta;
  stopScrollAnimation();
  // At once, so the frame this mounts in shows the same content, and JavaScript
  // hears of it.
  lastScrollEventTime_.reset();
  scrollWithinContent(offset);
  // Back to the start, if it was close, as new content there should show.
  const auto threshold =
      propsAs<ScrollViewProps>()
          .maintainVisibleContentPosition->autoscrollToTopThreshold;
  if (threshold && start <= *threshold) {
    (horizontal_ ? offset.x : offset.y) = 0;
    scrollTo(offset, /*animated=*/true);
  }
}

} // namespace rngtk
