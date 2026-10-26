#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace rngtk {

using namespace facebook::react;

extern const char ToolbarViewComponentName[];

// Keeps a toolbar view's children, its bars and its content, views of their
// own, which the AdwToolbarView lays out: React Native would flatten a bar
// that only lays out its children into the toolbar view.
class ToolbarViewShadowNode final : public ConcreteViewShadowNode<
                                        ToolbarViewComponentName,
                                        AdwToolbarViewProps,
                                        AdwToolbarViewEventEmitter> {
 public:
  using ConcreteViewShadowNode::ConcreteViewShadowNode;

  static ShadowNodeTraits BaseTraits() {
    auto traits = ConcreteViewShadowNode::BaseTraits();
    traits.set(ShadowNodeTraits::Trait::ChildrenFormStackingContext);
    return traits;
  }
};

using ToolbarViewComponentDescriptor =
    ConcreteComponentDescriptor<ToolbarViewShadowNode>;

} // namespace rngtk
