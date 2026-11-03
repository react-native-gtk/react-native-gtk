#pragma once

#include <react/renderer/components/view/ViewEventEmitter.h>
#include <react/renderer/components/view/ViewProps.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk {

// `packages/gtk/slot`'s spec.
class SlotProps final : public facebook::react::ViewProps {
 public:
  SlotProps() = default;
  SlotProps(
      const facebook::react::PropsParserContext& context,
      const SlotProps& sourceProps,
      const facebook::react::RawProps& rawProps);

  std::string name;
};

extern const char SlotComponentName[];

using SlotShadowNode = SizedByGtkShadowNode<
    SlotComponentName,
    SlotProps,
    facebook::react::ViewEventEmitter>;
using SlotComponentDescriptor = SizedByGtkComponentDescriptor<SlotShadowNode>;

// Shows a Slot: a view, laid out by React Native, which its container's GTK
// widget holds, and GTK sizes.
class SlotComponentView : public ComponentView {
 public:
  using ComponentView::ComponentView;

  // Its name, once it has props, which it has before it is mounted.
  const std::string& name() const {
    return propsAs<SlotProps>().name;
  }

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
