#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char BoxedListComponentName[] = "AdwBoxedList";

// Lays out a BoxedList as tall as its list box, as GTK measures it where it
// is. Its width is its style's. GTK places its rows;
// Yoga lays them out too, but only for what a TextInput's layout gives it, its
// text, as their frames show nothing.
class BoxedListShadowNode final
    : public SizedByGtkShadowNode<
          BoxedListComponentName,
          facebook::react::AdwBoxedListProps,
          facebook::react::AdwBoxedListEventEmitter> {
 public:
  using SizedByGtkShadowNode::SizedByGtkShadowNode;

  // Whatever its style and its rows say.
  void setHeight(facebook::react::Float height) const {
    ensureUnsealed();
    auto style = yogaNode_.style();
    style.setDimension(
        facebook::yoga::Dimension::Height,
        facebook::yoga::StyleSizeLength::points(height));
    yogaNode_.setStyle(style);
    yogaNode_.setDirty(true);
  }
};

class BoxedListComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<
          BoxedListShadowNode> {
 public:
  using ConcreteComponentDescriptor::ConcreteComponentDescriptor;

  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    const auto& node = static_cast<const BoxedListShadowNode&>(shadowNode);
    if (const auto& natural = node.getStateData().natural) {
      node.setHeight(natural->height);
    }
    ConcreteComponentDescriptor::adopt(shadowNode);
  }
};

} // namespace rngtk::adwaita
