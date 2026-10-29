#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char ViewSwitcherComponentName[] = "AdwViewSwitcher";
inline constexpr char ViewSwitcherBarComponentName[] = "AdwViewSwitcherBar";

// Lay out a switcher at the size GTK gives it, as a header bar's title
// widget or a toolbar view's bar, or, in a view, as its buttons need: a view
// switcher bar not at all while hidden.
using ViewSwitcherShadowNode = SizedByGtkLeafShadowNode<
    ViewSwitcherComponentName,
    facebook::react::AdwViewSwitcherProps,
    facebook::react::AdwViewSwitcherEventEmitter>;
using ViewSwitcherBarShadowNode = SizedByGtkLeafShadowNode<
    ViewSwitcherBarComponentName,
    facebook::react::AdwViewSwitcherBarProps,
    facebook::react::AdwViewSwitcherBarEventEmitter>;

using ViewSwitcherComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewSwitcherShadowNode>;
using ViewSwitcherBarComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewSwitcherBarShadowNode>;

} // namespace rngtk::adwaita
