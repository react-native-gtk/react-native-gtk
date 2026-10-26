#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace rngtk {

using namespace facebook::react;

// Sets the height header bars measure to until their views measure their
// own: an AdwHeaderBar's, which the package measures on the main thread, the
// only one GTK widgets can be measured on, before surfaces start.
void setDefaultHeaderBarHeight(Float height);

// What a header bar's view measures of its AdwHeaderBar.
struct HeaderBarState {
  HeaderBarState();
  explicit HeaderBarState(Float height) : height(height) {}

  Float height;
};

extern const char HeaderBarComponentName[];

// Measures a HeaderBar as tall as its AdwHeaderBar, as its state says, and as
// wide as its parent lets it be.
class HeaderBarShadowNode final : public ConcreteViewShadowNode<
                                      HeaderBarComponentName,
                                      AdwHeaderBarProps,
                                      AdwHeaderBarEventEmitter,
                                      HeaderBarState> {
 public:
  using ConcreteViewShadowNode::ConcreteViewShadowNode;

  static ShadowNodeTraits BaseTraits() {
    auto traits = ConcreteViewShadowNode::BaseTraits();
    traits.set(ShadowNodeTraits::Trait::LeafYogaNode);
    traits.set(ShadowNodeTraits::Trait::MeasurableYogaNode);
    return traits;
  }

  Size measureContent(
      const LayoutContext& layoutContext,
      const LayoutConstraints& layoutConstraints) const override;
};

using HeaderBarComponentDescriptor =
    ConcreteComponentDescriptor<HeaderBarShadowNode>;

} // namespace rngtk
