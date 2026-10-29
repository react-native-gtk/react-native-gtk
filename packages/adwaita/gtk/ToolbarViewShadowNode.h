#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace rngtk::adwaita {

inline constexpr char ToolbarViewComponentName[] = "AdwToolbarView";

// Keeps a toolbar view's children, its bars and its content, views of their
// own, which the AdwToolbarView lays out: React Native would flatten a bar
// that only lays out its children into the toolbar view.
class ToolbarViewShadowNode final
    : public facebook::react::ConcreteViewShadowNode<
          ToolbarViewComponentName,
          facebook::react::AdwToolbarViewProps,
          facebook::react::AdwToolbarViewEventEmitter> {
 public:
  using ConcreteViewShadowNode::ConcreteViewShadowNode;

  static facebook::react::ShadowNodeTraits BaseTraits() {
    auto traits = ConcreteViewShadowNode::BaseTraits();
    traits.set(
        facebook::react::ShadowNodeTraits::Trait::ChildrenFormStackingContext);
    return traits;
  }
};

using ToolbarViewComponentDescriptor =
    facebook::react::ConcreteComponentDescriptor<ToolbarViewShadowNode>;

} // namespace rngtk::adwaita
