#include "components/ScrollViewComponentView.h"

#include "app/ReducedMotion.h"
#include "mounting/ViewPropsConversions.h"
#include "mounting/ViewWidget.h"

#include <algorithm>
#include <cmath>

namespace rngtk {

using namespace facebook::react;

namespace {

constexpr gint64 kScrollAnimationDurationUs = 250'000;

// What axes a transform flips, if it does nothing else, as an inverted list's
// does.
struct Flip {
  bool x{false};
  bool y{false};

  bool operator==(const Flip& other) const = default;
};

Flip flipOf(const ViewProps& props) {
  const auto& operations = props.transform.operations;
  if (props.transformOrigin.isSet() || operations.size() != 1 ||
      operations[0].type != TransformOperationType::Scale) {
    return {};
  }
  // Scales are plain numbers, whatever the size they resolve against.
  const auto x = operations[0].x.resolve(0);
  const auto y = operations[0].y.resolve(0);
  if (std::abs(x) != 1 || std::abs(y) != 1) {
    return {};
  }
  return {.x = x < 0, .y = y < 0};
}

// React Native sends onScroll at most once per this time, at most once a
// frame by default, as on iOS.
HighResDuration scrollEventThrottle(const ScrollViewProps& props) {
  constexpr Float kFrameMs = 1000.0F / 60;
  return props.scrollEventThrottle <= kFrameMs
      ? HighResDuration::zero()
      : HighResDuration::fromDOMHighResTimeStamp(props.scrollEventThrottle);
}

} // namespace

ScrollViewComponentView::ScrollViewComponentView(
    RngtkView* view,
    std::shared_ptr<const DesktopSettings> desktopSettings)
    : ComponentView(view),
      scrolledWindow_(GTK_SCROLLED_WINDOW(gtk_scrolled_window_new())),
      viewport_(GTK_VIEWPORT(gtk_viewport_new(nullptr, nullptr))),
      desktopSettings_(std::move(desktopSettings)) {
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
  // Right to left, GTK mirrors the horizontal scrollbar's range, though the
  // offset counts from the left: it would show the other end, and drag the
  // other way.
  GtkWidget* range = gtk_widget_get_first_child(
      gtk_scrolled_window_get_hscrollbar(scrolledWindow_));
  if (GTK_IS_RANGE(range)) {
    gtk_range_set_flippable(GTK_RANGE(range), FALSE);
  }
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
  const auto flip = flipOf(newProps);
  setFlip(flip.x, flip.y);
  if (previousProps == nullptr
          ? newProps.contentOffset != Point{}
          : newProps.contentOffset != previousProps->contentOffset) {
    pendingContentOffset_ = newProps.contentOffset;
  }
  horizontal_ = newProps.horizontal;
  // EXTERNAL hides the scrollbar, and the user still scrolls. NEVER leaves
  // their scrolling to the view's parents; scrollTo and contentOffset still
  // place the content. The shadow node leaves the scrollbar room as it shows.
  const auto otherAxis =
      scrollEnabled_ ? GTK_POLICY_EXTERNAL : GTK_POLICY_NEVER;
  const auto scrollAxis =
      showsScrollbar(newProps) ? GTK_POLICY_AUTOMATIC : otherAxis;
  gtk_scrolled_window_set_policy(
      scrolledWindow_,
      newProps.horizontal ? scrollAxis : otherAxis,
      newProps.horizontal ? otherAxis : scrollAxis);
  scrollEventThrottle_ = scrollEventThrottle(newProps);
}

void ScrollViewComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ = std::static_pointer_cast<const ScrollViewShadowNode::ConcreteState>(
      state);
  updateScrollbars();
}

void ScrollViewComponentView::desktopSettingsChanged(
    const DesktopSettings& /*settings*/) {
  updateScrollbars();
}

void ScrollViewComponentView::updateScrollbars() {
  const auto scrollbars = desktopSettings_->scrollbars();
  if (!state_ || state_->getData().scrollbars == scrollbars) {
    return;
  }
  state_->updateState(
      [scrollbars](const ScrollViewState& oldData)
          -> ScrollViewShadowNode::ConcreteState::SharedData {
        if (oldData.scrollbars == scrollbars) {
          return nullptr;
        }
        auto newData = oldData;
        newData.scrollbars = scrollbars;
        return std::make_shared<const ScrollViewState>(newData);
      });
}

void ScrollViewComponentView::finalizeUpdates(UpdateMask /*updateMask*/) {
  // Inside the border it draws, as Android clips the content to its padding
  // box. Not the layout's border, which has the scrollbar's room, where the
  // scrolled window shows its scrollbar.
  setViewNativeChildLayout(
      view_,
      resolveBorderWidths(propsAs<ScrollViewProps>(), layoutMetrics_),
      /*baseline=*/-1);
  auto offset = contentOffset();
  const bool keepsOffsetFromRight =
      scrollsFromRight() && firstVisibleView_ == nullptr;
  if (keepsOffsetFromRight) {
    // Content at its end, on the left, leaves what shows in place, and the
    // scroll view starts at the right, as Android keeps the distance to the
    // content's right edge. Unless maintainVisibleContentPosition keeps its
    // views in place, once mounted.
    offset.x = endOffset().x - lastOffsetFromRight();
  }
  if (isFlipped()) {
    // New content goes at the far end of the offsets, which the scrolled
    // window counts from the other: the same offset stays where it is, as in a
    // view that is flipped whole.
    isAnimationStep_ = true;
    scrollWithinContent(offset);
    isAnimationStep_ = false;
    updateFlipTransform();
  } else if (keepsOffsetFromRight) {
    scrollWithinContent(offset);
  }
  if (keepsOffsetFromRight) {
    // A flipped view's scrolled window, which counts from the right, hasn't
    // moved.
    onScroll();
  }
  applyPendingContentOffset();
}

bool ScrollViewComponentView::showsTransformItself(
    const ViewProps& props) const {
  return flipOf(props) != Flip{};
}

void ScrollViewComponentView::setFlip(bool flipX, bool flipY) {
  if (flipX == flipX_ && flipY == flipY_) {
    return;
  }
  // Held while it is detached.
  g_autoptr(GtkWidget) content = contentView_ != nullptr
      ? GTK_WIDGET(g_object_ref(contentView_))
      : nullptr;
  if (content != nullptr) {
    detachContent();
  }
  flipX_ = flipX;
  flipY_ = flipY;
  if (content != nullptr) {
    attachContent(content);
  }
}

void ScrollViewComponentView::attachContent(GtkWidget* content) {
  contentView_ = content;
  if (!isFlipped()) {
    gtk_viewport_set_child(viewport_, content);
    return;
  }
  flipContainer_ = gtk_fixed_new();
  // The transform places the content from the left, in any direction.
  gtk_widget_set_direction(flipContainer_, GTK_TEXT_DIR_LTR);
  gtk_widget_set_halign(flipContainer_, GTK_ALIGN_START);
  gtk_widget_set_valign(flipContainer_, GTK_ALIGN_START);
  gtk_viewport_set_child(viewport_, flipContainer_);
  gtk_fixed_put(GTK_FIXED(flipContainer_), content, 0, 0);
  flipFrame_ = {};
  updateFlipTransform();
}

void ScrollViewComponentView::detachContent() {
  if (flipContainer_ != nullptr) {
    gtk_fixed_remove(GTK_FIXED(flipContainer_), contentView_);
    flipContainer_ = nullptr;
  }
  gtk_viewport_set_child(viewport_, nullptr);
  contentView_ = nullptr;
}

void ScrollViewComponentView::updateFlipTransform() {
  if (flipContainer_ == nullptr) {
    return;
  }
  // Around the larger of the content and the page, so short content ends up at
  // the view's far end, as in a view that is flipped whole.
  const auto content = contentSize();
  const auto frame = pageSize();
  const Size size{
      .width = std::ceil(std::max(content.width, frame.width)),
      .height = std::ceil(std::max(content.height, frame.height))};
  // Content that fits is at the right, right to left.
  const Rect flipFrame{
      .origin =
          {.x = state_ ? state_->getData().contentBoundingRect.origin.x : 0},
      .size = size};
  if (flipFrame == flipFrame_) {
    return;
  }
  flipFrame_ = flipFrame;
  const graphene_point_t origin{
      flipX_ ? static_cast<float>(size.width) : 0,
      flipY_ ? static_cast<float>(size.height) : 0};
  GskTransform* transform = gsk_transform_scale(
      gsk_transform_translate(nullptr, &origin),
      flipX_ ? -1.0F : 1.0F,
      flipY_ ? -1.0F : 1.0F);
  const graphene_point_t position{static_cast<float>(flipFrame.origin.x), 0};
  transform = gsk_transform_translate(transform, &position);
  gtk_fixed_set_child_transform(
      GTK_FIXED(flipContainer_), contentView_, transform);
  gsk_transform_unref(transform);
}

double ScrollViewComponentView::mirrored(
    GtkAdjustment* adjustment,
    double value,
    bool flipped) {
  if (!flipped) {
    return value;
  }
  const double page = gtk_adjustment_get_page_size(adjustment);
  return std::max(gtk_adjustment_get_upper(adjustment), page) - page - value;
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
  attachContent(GTK_WIDGET(child));
}

void ScrollViewComponentView::unmountChild(RngtkView* child, int /*index*/) {
  detachContent();
  setViewHasNoMinimumSize(child, false);
}

Point ScrollViewComponentView::contentOffset() const {
  GtkAdjustment* horizontal =
      gtk_scrolled_window_get_hadjustment(scrolledWindow_);
  GtkAdjustment* vertical =
      gtk_scrolled_window_get_vadjustment(scrolledWindow_);
  return Point{
      .x = static_cast<Float>(
          mirrored(horizontal, gtk_adjustment_get_value(horizontal), flipX_)),
      .y = static_cast<Float>(
          mirrored(vertical, gtk_adjustment_get_value(vertical), flipY_))};
}

Float ScrollViewComponentView::lastOffsetFromRight() const {
  GtkAdjustment* horizontal =
      gtk_scrolled_window_get_hadjustment(scrolledWindow_);
  return static_cast<Float>(
      mirrored(horizontal, contentOffset().x, /*flipped=*/true));
}

Size ScrollViewComponentView::contentSize() const {
  if (state_) {
    // As the viewport rounds it, which a flipped view counts offsets from.
    const auto size = state_->getData().contentBoundingRect.size;
    return countsFromEnd()
        ? Size{.width = std::ceil(size.width), .height = std::ceil(size.height)}
        : size;
  }
  return Size{
      .width = static_cast<Float>(gtk_adjustment_get_upper(
          gtk_scrolled_window_get_hadjustment(scrolledWindow_))),
      .height = static_cast<Float>(gtk_adjustment_get_upper(
          gtk_scrolled_window_get_vadjustment(scrolledWindow_)))};
}

Point ScrollViewComponentView::endOffset() const {
  const auto content = contentSize();
  const auto frame = pageSize();
  return Point{
      .x = std::max<Float>(0, content.width - frame.width),
      .y = std::max<Float>(0, content.height - frame.height)};
}

void ScrollViewComponentView::scrollTo(Point offset, bool animated) {
  stopScrollAnimation();
  // Ends any coasting from the user's scrolling, as setting the offset does on
  // iOS: it would put the content back where it was headed, on its next frame.
  gtk_scrolled_window_set_kinetic_scrolling(scrolledWindow_, FALSE);
  gtk_scrolled_window_set_kinetic_scrolling(scrolledWindow_, TRUE);
  GdkFrameClock* frameClock =
      gtk_widget_get_frame_clock(GTK_WIDGET(scrolledWindow_));
  if (!animated ||
      prefersReducedMotion(
          gtk_widget_get_settings(GTK_WIDGET(scrolledWindow_))) ||
      frameClock == nullptr) {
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

Size ScrollViewComponentView::pageSize() const {
  const auto& frame = layoutMetrics_.frame.size;
  const auto& border = layoutMetrics_.borderWidth;
  const Size size{
      .width = std::max<Float>(0, frame.width - border.left - border.right),
      .height = std::max<Float>(0, frame.height - border.top - border.bottom)};
  return countsFromEnd()
      ? Size{.width = std::ceil(size.width), .height = std::ceil(size.height)}
      : size;
}

void ScrollViewComponentView::scrollWithinContent(Point offset) {
  const auto content = contentSize();
  const auto frame = pageSize();
  const auto end = endOffset();
  const auto value = [](Float offset, Float end, bool flipped) {
    return flipped ? end - std::clamp<Float>(offset, 0, end) : offset;
  };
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
      value(offset.x, end.x, flipX_),
      content.width,
      frame.width);
  configure(
      gtk_scrolled_window_get_vadjustment(scrolledWindow_),
      value(offset.y, end.y, flipY_),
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
  GtkAdjustment* horizontal =
      gtk_scrolled_window_get_hadjustment(self->scrolledWindow_);
  GtkAdjustment* vertical =
      gtk_scrolled_window_get_vadjustment(self->scrolledWindow_);
  self->isAnimationStep_ = true;
  gtk_adjustment_set_value(
      horizontal,
      mirrored(horizontal, from.x + (to.x - from.x) * eased, self->flipX_));
  gtk_adjustment_set_value(
      vertical,
      mirrored(vertical, from.y + (to.y - from.y) * eased, self->flipY_));
  self->isAnimationStep_ = false;
  if (progress >= 1) {
    self->animationTickId_ = 0;
    return G_SOURCE_REMOVE;
  }
  return G_SOURCE_CONTINUE;
}

void ScrollViewComponentView::onScroll() {
  const auto offset = contentOffset();
  // As a flipped view's new content moves the scrolled window, not the offset.
  if (offset == lastOffset_) {
    return;
  }
  lastOffset_ = offset;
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
    // Right to left, the views go from the right.
    const bool isVisible = scrollsFromRight()
        ? frame.origin.x < offset.x + pageSize().width
        : horizontal_ ? frame.origin.x + frame.size.width > offset.x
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
  auto offset = contentOffset();
  const Float start = horizontal_ ? offset.x : offset.y;
  // How far it was from the start, and how far the view moved from it. Right
  // to left, the start is the content's right edge, which moves as the content
  // changes size, and which the viewport would follow.
  Float fromStart = start;
  Float movedFromStart = delta;
  if (scrollsFromRight()) {
    fromStart = lastOffsetFromRight();
    movedFromStart = endOffset().x - (start + fromStart) - delta;
  }
  if (std::abs(delta) <= 0.5F && std::abs(movedFromStart) <= 0.5F) {
    return;
  }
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
  if (threshold && std::abs(movedFromStart) > 0.5F && fromStart <= *threshold) {
    (horizontal_ ? offset.x : offset.y) =
        scrollsFromRight() ? endOffset().x : 0;
    scrollTo(offset, /*animated=*/true);
  }
}

} // namespace rngtk
