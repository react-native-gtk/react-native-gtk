#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/ComponentView.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char ViewSwitcherSidebarSlotComponentName[] =
    "AdwViewSwitcherSidebarSlot";

// A slot takes the width the sidebar gives it, and lays out what it holds at
// that width.
using ViewSwitcherSidebarSlotShadowNode = SizedByGtkWidthShadowNode<
    ViewSwitcherSidebarSlotComponentName,
    facebook::react::AdwViewSwitcherSidebarSlotProps,
    facebook::react::AdwViewSwitcherSidebarSlotEventEmitter>;

using ViewSwitcherSidebarSlotComponentDescriptor =
    SizedByGtkWidthComponentDescriptor<ViewSwitcherSidebarSlotShadowNode>;

// Shows a ViewSwitcherSidebarSlot: a view, laid out by React Native, which the
// view switcher sidebar shows above its rows or below them, and whose width
// GTK gives.
class ViewSwitcherSidebarSlotComponentView : public ComponentView {
 public:
  using ComponentView::ComponentView;

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& /*oldState*/) override {
    sizedByGtk_.updateState(state);
  }

 public:
  // Where it goes, once it has props, which it has before it is mounted.
  facebook::react::AdwViewSwitcherSidebarSlotSlot slot() const {
    return propsAs<facebook::react::AdwViewSwitcherSidebarSlotProps>().slot;
  }

 private:
  SizedByGtk sizedByGtk_{view_, SizedByGtk::Sizes::Width};
};

} // namespace rngtk::adwaita
