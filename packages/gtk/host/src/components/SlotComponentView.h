#pragma once

#include <react/renderer/components/RNGtkSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

#include <string>

namespace rngtk {

// `packages/gtk/slot`'s spec.
inline constexpr char SlotComponentName[] = "GtkSlot";

using SlotShadowNode = SizedByGtkShadowNode<
    SlotComponentName,
    facebook::react::GtkSlotProps,
    facebook::react::GtkSlotEventEmitter>;
using SlotComponentDescriptor = SizedByGtkComponentDescriptor<SlotShadowNode>;

// Shows a Slot: a view, laid out by React Native, which its container's GTK
// widget holds, and GTK sizes.
class SlotComponentView : public ComponentView {
 public:
  using ComponentView::ComponentView;

  // Its name, once it has props, which it has before it is mounted.
  const std::string& name() const {
    return propsAs<facebook::react::GtkSlotProps>().name;
  }

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;

 private:
  SizedByGtk sizedByGtk_{view_};
};

} // namespace rngtk
