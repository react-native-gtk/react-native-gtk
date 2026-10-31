#pragma once

#include <rngtk/ComponentView.h>

#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>
#include <react/renderer/components/scrollview/ScrollViewShadowNode.h>
#include <react/timing/primitives.h>

#include <memory>
#include <optional>
#include <utility>
#include <vector>

namespace rngtk {

// Shows a ScrollView: its view shows a GtkScrolledWindow, which scrolls with
// scrollbars, the mouse wheel, the touchpad and touch drags, and whose
// viewport holds the content container, its one React child. Reports
// scrolling with onScroll, keeps the offset in the shadow node's state, as
// iOS does, and runs scrollTo and scrollToEnd.
class ScrollViewComponentView : public ComponentView {
 public:
  explicit ScrollViewComponentView(RngtkView* view);
  ~ScrollViewComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;
  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  void finalizeUpdates(UpdateMask updateMask) override;

 private:
  facebook::react::Point contentOffset() const;

  // Sets the scrolled window's bounds to the content's size in the shadow tree,
  // which it only knows once GTK has allocated the viewport, and scrolls to
  // `offset`, or as close as that size allows.
  void scrollWithinContent(facebook::react::Point offset);
  // Scrolls so `offset` of the content is at the top left, or as close as the
  // content allows.
  void scrollTo(facebook::react::Point offset, bool animated);
  void scrollToEnd(bool animated);
  void stopScrollAnimation();
  // Lets the user scroll the view, or leaves their scrolling to its parents.
  void setScrollEnabled(bool enabled);
  // Scrolls to the contentOffset prop, with the content's size from the shadow
  // tree, before GTK allocates the viewport, once the content is that large.
  void applyPendingContentOffset();

  static void onAdjustmentValueChanged(
      GtkAdjustment* adjustment,
      gpointer componentView);
  static gboolean onScrollAnimationTick(
      GtkWidget* widget,
      GdkFrameClock* frameClock,
      gpointer componentView);
  void onScroll();

  GtkScrolledWindow* scrolledWindow_;
  GtkViewport* viewport_;
  bool horizontal_{false};
  bool scrollEnabled_{true};
  // The input controllers of the scrolled window while scrolling is disabled,
  // with their phases to go back to.
  std::vector<std::pair<GtkEventController*, GtkPropagationPhase>>
      disabledControllers_;
  // The contentOffset prop until the content is large enough for it.
  std::optional<facebook::react::Point> pendingContentOffset_;

  // An animated scroll in progress.
  guint animationTickId_{0};
  gint64 animationStartTime_{0};
  graphene_point_t animationFrom_{};
  graphene_point_t animationTo_{};

  // Where scrolling keeps the content offset.
  std::shared_ptr<const facebook::react::ScrollViewShadowNode::ConcreteState>
      state_;
  // The shortest time between two onScroll events.
  facebook::react::HighResDuration scrollEventThrottle_;
  std::optional<facebook::react::HighResTimeStamp> lastScrollEventTime_;
};

} // namespace rngtk
