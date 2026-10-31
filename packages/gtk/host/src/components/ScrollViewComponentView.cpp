#include "components/ScrollViewComponentView.h"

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
  setScrollEnabled(true);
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
  setScrollEnabled(newProps.scrollEnabled);
  if (previousProps == nullptr
          ? newProps.contentOffset != Point{}
          : newProps.contentOffset != previousProps->contentOffset) {
    pendingContentOffset_ = newProps.contentOffset;
  }
  horizontal_ = newProps.horizontal;
  // EXTERNAL hides the scrollbar without making the view as large as its
  // content, unlike NEVER.
  const auto policy = [](bool scrolls, bool showsIndicator) {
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
  gtk_viewport_set_child(viewport_, GTK_WIDGET(child));
}

void ScrollViewComponentView::unmountChild(RngtkView* child, int /*index*/) {
  gtk_viewport_set_child(viewport_, nullptr);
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

void ScrollViewComponentView::scrollTo(Point offset, bool animated) {
  stopScrollAnimation();
  if (!animated) {
    if (state_) {
      scrollWithinContent(offset);
    } else {
      gtk_adjustment_set_value(
          gtk_scrolled_window_get_hadjustment(scrolledWindow_), offset.x);
      gtk_adjustment_set_value(
          gtk_scrolled_window_get_vadjustment(scrolledWindow_), offset.y);
    }
    return;
  }
  const auto current = contentOffset();
  animationFrom_ = {current.x, current.y};
  animationTo_ = {offset.x, offset.y};
  GdkFrameClock* frameClock =
      gtk_widget_get_frame_clock(GTK_WIDGET(scrolledWindow_));
  animationStartTime_ = frameClock != nullptr
      ? gdk_frame_clock_get_frame_time(frameClock)
      : g_get_monotonic_time();
  animationTickId_ = gtk_widget_add_tick_callback(
      GTK_WIDGET(scrolledWindow_), onScrollAnimationTick, this, nullptr);
}

void ScrollViewComponentView::scrollToEnd(bool animated) {
  auto offset = contentOffset();
  GtkAdjustment* adjustment = horizontal_
      ? gtk_scrolled_window_get_hadjustment(scrolledWindow_)
      : gtk_scrolled_window_get_vadjustment(scrolledWindow_);
  const auto end = static_cast<Float>(
      gtk_adjustment_get_upper(adjustment) -
      gtk_adjustment_get_page_size(adjustment));
  (horizontal_ ? offset.x : offset.y) = end;
  scrollTo(offset, animated);
}

void ScrollViewComponentView::stopScrollAnimation() {
  if (animationTickId_ != 0) {
    gtk_widget_remove_tick_callback(
        GTK_WIDGET(scrolledWindow_), animationTickId_);
    animationTickId_ = 0;
  }
}

void ScrollViewComponentView::setScrollEnabled(bool enabled) {
  if (enabled == scrollEnabled_) {
    return;
  }
  scrollEnabled_ = enabled;
  if (enabled) {
    for (const auto& [controller, phase] : disabledControllers_) {
      gtk_event_controller_set_propagation_phase(controller, phase);
      g_object_unref(controller);
    }
    disabledControllers_.clear();
    return;
  }
  GListModel* controllers =
      gtk_widget_observe_controllers(GTK_WIDGET(scrolledWindow_));
  const guint count = g_list_model_get_n_items(controllers);
  for (guint index = 0; index < count; ++index) {
    auto* controller =
        GTK_EVENT_CONTROLLER(g_list_model_get_item(controllers, index));
    disabledControllers_.emplace_back(
        controller, gtk_event_controller_get_propagation_phase(controller));
    gtk_event_controller_set_propagation_phase(controller, GTK_PHASE_NONE);
  }
  g_object_unref(controllers);
}

void ScrollViewComponentView::scrollWithinContent(Point offset) {
  const auto& content = state_->getData().contentBoundingRect.size;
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
  static_cast<ScrollViewComponentView*>(componentView)->onScroll();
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
  gtk_adjustment_set_value(
      gtk_scrolled_window_get_hadjustment(self->scrolledWindow_),
      from.x + (to.x - from.x) * eased);
  gtk_adjustment_set_value(
      gtk_scrolled_window_get_vadjustment(self->scrolledWindow_),
      from.y + (to.y - from.y) * eased);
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
  event.contentSize = {
      .width = static_cast<Float>(gtk_adjustment_get_upper(horizontal)),
      .height = static_cast<Float>(gtk_adjustment_get_upper(vertical))};
  event.containerSize = {
      .width = static_cast<Float>(gtk_adjustment_get_page_size(horizontal)),
      .height = static_cast<Float>(gtk_adjustment_get_page_size(vertical))};
  event.zoomScale = 1;
  event.timestamp = static_cast<Float>(now.toDOMHighResTimeStamp() / 1000);
  emitter->onScroll(event);
}

} // namespace rngtk
