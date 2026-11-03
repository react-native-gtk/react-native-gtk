#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace rngtk::adwaita {

inline constexpr char StatusPageComponentName[] = "AdwStatusPage";

// Keeps a status page's child a view of its own, which the AdwStatusPage
// places: React Native would flatten a view that only lays out its children
// into the status page.
class StatusPageShadowNode final
    : public facebook::react::ConcreteViewShadowNode<
          StatusPageComponentName,
          facebook::react::AdwStatusPageProps,
          facebook::react::AdwStatusPageEventEmitter> {
 public:
  using ConcreteViewShadowNode::ConcreteViewShadowNode;

  static facebook::react::ShadowNodeTraits BaseTraits() {
    auto traits = ConcreteViewShadowNode::BaseTraits();
    traits.set(
        facebook::react::ShadowNodeTraits::Trait::ChildrenFormStackingContext);
    return traits;
  }
};

using StatusPageComponentDescriptor =
    facebook::react::ConcreteComponentDescriptor<StatusPageShadowNode>;

} // namespace rngtk::adwaita
