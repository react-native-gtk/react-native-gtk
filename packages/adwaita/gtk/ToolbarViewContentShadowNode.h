#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace rngtk {

using namespace facebook::react;

// The size GTK allocated a toolbar view's content, which its view reports,
// or none before GTK has allocated it.
struct ToolbarViewContentState {
  Size size;
};

extern const char ToolbarViewContentComponentName[];

// Lays out a toolbar view's content at the size GTK gave it, between the
// bars, as GTK, not Yoga, sizes what a toolbar view holds. Until GTK has,
// it is laid out as its style says, which fills the same space.
class ToolbarViewContentShadowNode final
    : public ConcreteViewShadowNode<
          ToolbarViewContentComponentName,
          AdwToolbarViewContentProps,
          AdwToolbarViewContentEventEmitter,
          ToolbarViewContentState> {
 public:
  using ConcreteViewShadowNode::ConcreteViewShadowNode;

  // Takes the size its state holds, if any: neither more nor less, whatever
  // its style says.
  void adjustLayoutWithState() const;
};

class ToolbarViewContentComponentDescriptor final
    : public ConcreteComponentDescriptor<ToolbarViewContentShadowNode> {
 public:
  using ConcreteComponentDescriptor::ConcreteComponentDescriptor;

  void adopt(ShadowNode& shadowNode) const override {
    static_cast<const ToolbarViewContentShadowNode&>(shadowNode)
        .adjustLayoutWithState();
    ConcreteComponentDescriptor::adopt(shadowNode);
  }
};

} // namespace rngtk
