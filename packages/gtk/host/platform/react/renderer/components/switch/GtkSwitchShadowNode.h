#pragma once

// The GTK platform's Switch shadow node, as Android has its own
// (androidswitch/AndroidSwitchShadowNode.h): a Switch measures as its
// GtkSwitch, which GTK measures where it is, as libadwaita gives a switch in
// a header bar margins.

#include <react/renderer/components/FBReactNativeSpec/EventEmitters.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace facebook::react {

extern const char GtkSwitchComponentName[];

// Sets the size Switches measure as until their views measure their own: a
// GtkSwitch's out of any window, which the host measures on the main thread,
// the only one GTK widgets can be measured on, before surfaces start.
void setDefaultGtkSwitchSize(Size size);

// The size of a Switch's GtkSwitch, which its view measures.
struct GtkSwitchState {
  GtkSwitchState();
  explicit GtkSwitchState(Size size) : size(size) {}

  Size size;
};

class GtkSwitchShadowNode final : public ConcreteViewShadowNode<
                                      GtkSwitchComponentName,
                                      SwitchProps,
                                      SwitchEventEmitter,
                                      GtkSwitchState> {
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

using GtkSwitchComponentDescriptor =
    ConcreteComponentDescriptor<GtkSwitchShadowNode>;

} // namespace facebook::react
