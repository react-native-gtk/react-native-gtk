#pragma once

#include "ComponentView.h"

#include <react/renderer/components/scrollview/ScrollViewEventEmitter.h>
#include <react/renderer/components/scrollview/ScrollViewShadowNode.h>
#include <react/timing/primitives.h>

#include <memory>
#include <optional>

namespace rngtk {

using namespace facebook::react;

// Shows a ScrollView: its view scrolls a GtkScrolledWindow, whose viewport
// holds the content container, its one React child. Reports scrolling with
// onScroll, keeps the offset in the shadow node's state, as iOS does, and
// runs scrollTo and scrollToEnd.
class ScrollViewComponentView : public ComponentView {
 public:
  explicit ScrollViewComponentView(RngtkView* view);
  ~ScrollViewComponentView() override;

  void update(const ShadowView& shadowView) override;
  void runCommand(const std::string& commandName, const folly::dynamic& args)
      override;
  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

 private:
  void onScroll(const ScrollMetrics& metrics);

  std::shared_ptr<const ScrollViewShadowNode::ConcreteState> state_;
  std::shared_ptr<const ScrollViewEventEmitter> eventEmitter_;
  // The shortest time between two onScroll events.
  HighResDuration scrollEventThrottle_;
  std::optional<HighResTimeStamp> lastScrollEventTime_;
};

} // namespace rngtk
