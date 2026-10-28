#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk {

using namespace facebook::react;

extern const char ViewSwitcherComponentName[];
extern const char ViewSwitcherBarComponentName[];

// Lay out a switcher at the size GTK gave it: a view switcher in a header
// bar as wide as its buttons, and a view switcher bar as a toolbar view's
// bar, as tall as its buttons, or not at all while hidden.
using ViewSwitcherShadowNode = SizedByGtkShadowNode<
    ViewSwitcherComponentName,
    AdwViewSwitcherProps,
    AdwViewSwitcherEventEmitter>;
using ViewSwitcherBarShadowNode = SizedByGtkShadowNode<
    ViewSwitcherBarComponentName,
    AdwViewSwitcherBarProps,
    AdwViewSwitcherBarEventEmitter>;

using ViewSwitcherComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewSwitcherShadowNode>;
using ViewSwitcherBarComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewSwitcherBarShadowNode>;

} // namespace rngtk
