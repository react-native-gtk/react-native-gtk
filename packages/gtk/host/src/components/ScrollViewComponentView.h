#pragma once

#include "app/DesktopSettings.h"
#include "components/ScrollViewShadowNode.h"

#include <rngtk/ComponentView.h>

#include <React/Timing.h>
#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>

#include <memory>
#include <optional>
#include <utility>
#include <vector>

namespace rngtk {

// Shows a ScrollView: its view shows a GtkScrolledWindow, which scrolls with
// scrollbars, the mouse wheel, the touchpad and touch drags, and whose
// viewport holds the content container, its one React child. Reports
// scrolling with onScroll, keeps the offset in the shadow node's state, as
// iOS does, and runs scrollTo and scrollToEnd. Keeps the room its scrollbars
// take in its state as the window state has it, which changes as the desktop
// turns overlay scrollbars on or off.
class ScrollViewComponentView : public ComponentView,
                                public MountingTransactionObserving,
                                public DesktopSettings::Observer {
 public:
  ScrollViewComponentView(
      RngtkView* view,
      std::shared_ptr<const DesktopSettings> desktopSettings);
  ~ScrollViewComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;
  void mountChild(RngtkView* child, int index) override;
  // A flip, as an inverted list has, goes on the content, inside the scrolled
  // window: to GTK, it scrolls as any list does, with its scrollbar where it
  // belongs, and the wheel, the keys and touch going the way they look. Offsets
  // still count as React Native's do, from the far end of the scrolled
  // window's.
  bool showsTransformItself(
      const facebook::react::ViewProps& props) const override;
  void unmountChild(RngtkView* child, int index) override;
  void mountingTransactionWillMount(
      const facebook::react::MountingTransaction& transaction) override;
  void mountingTransactionDidMount(
      const facebook::react::MountingTransaction& transaction) override;
  void desktopSettingsChanged(const DesktopSettings& settings) override;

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
  // How far it is from the content's right edge, at the content's last size,
  // which the scrolled window has until scrollWithinContent gives it the new.
  facebook::react::Float lastOffsetFromRight() const;
  // Keeps the state's scrollbars as the window state has them.
  void updateScrollbars();
  // The content's size, as the shadow tree mounted last has it: the scrolled
  // window only knows it once GTK has allocated the viewport.
  facebook::react::Size contentSize() const;
  // The size inside the view's border and its scrollbar's room, as the
  // scrolled window's page.
  facebook::react::Size pageSize() const;
  // The offset that shows the end of the content.
  facebook::react::Point endOffset() const;

  // Sets the scrolled window's bounds to the content's size, and scrolls to
  // `offset`, or as close as that size allows.
  void scrollWithinContent(facebook::react::Point offset);
  // Scrolls so `offset` of the content is at the top left, or as close as the
  // content allows.
  void scrollTo(facebook::react::Point offset, bool animated);
  void scrollToEnd(bool animated);
  void stopScrollAnimation();
  bool isFlipped() const {
    return flipX_ || flipY_;
  }
  // Whether it scrolls horizontally right to left, where it starts at the
  // right. Its offsets still count from the left, as on Android.
  bool scrollsFromRight() const {
    return horizontal_ &&
        layoutMetrics_.layoutDirection ==
        facebook::react::LayoutDirection::RightToLeft;
  }
  // Whether it keeps offsets from the content's end, which it rounds as the
  // viewport does.
  bool countsFromEnd() const {
    return isFlipped() || scrollsFromRight();
  }
  void setFlip(bool flipX, bool flipY);
  void attachContent(GtkWidget* content);
  void detachContent();
  void updateFlipTransform();
  // An offset as the scrolled window counts it from one as React Native does,
  // and the reverse.
  static double mirrored(GtkAdjustment* adjustment, double value, bool flipped);
  void clearFirstVisibleView();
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
  // The content container, the viewport's child, or in a flip the child of what
  // shows it flipped, the viewport's.
  GtkWidget* contentView_{nullptr};
  bool flipX_{false};
  bool flipY_{false};
  GtkWidget* flipContainer_{nullptr};
  facebook::react::Rect flipFrame_;
  // The offset onScroll last saw.
  std::optional<facebook::react::Point> lastOffset_;
  // While a transaction mounts: what maintainVisibleContentPosition keeps in
  // place, with a reference, and its frame before.
  GtkWidget* firstVisibleView_{nullptr};
  facebook::react::Rect firstVisibleFrame_;
  // The contentOffset prop until the content is large enough for it.
  std::optional<facebook::react::Point> pendingContentOffset_;

  // An animated scroll in progress.
  guint animationTickId_{0};
  gint64 animationStartTime_{0};
  graphene_point_t animationFrom_{};
  graphene_point_t animationTo_{};
  // Whether the animation is what moves the scrolled window.
  bool isAnimationStep_{false};

  // Where scrolling keeps the content offset.
  std::shared_ptr<const ScrollViewShadowNode::ConcreteState> state_;
  std::shared_ptr<const DesktopSettings> desktopSettings_;
  // The shortest time between two onScroll events.
  facebook::react::HighResDuration scrollEventThrottle_;
  std::optional<facebook::react::HighResTimeStamp> lastScrollEventTime_;
};

} // namespace rngtk
