#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk {

using namespace facebook::react;

extern const char ViewSwitcherComponentName[];
extern const char ViewSwitcherBarComponentName[];

// Lay out a switcher at the size GTK gives it, as a header bar's title
// widget or a toolbar view's bar, or, in a view, as its buttons need: a view
// switcher bar not at all while hidden.
using ViewSwitcherShadowNode = SizedByGtkLeafShadowNode<
    ViewSwitcherComponentName,
    AdwViewSwitcherProps,
    AdwViewSwitcherEventEmitter>;
using ViewSwitcherBarShadowNode = SizedByGtkLeafShadowNode<
    ViewSwitcherBarComponentName,
    AdwViewSwitcherBarProps,
    AdwViewSwitcherBarEventEmitter>;

using ViewSwitcherComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewSwitcherShadowNode>;
using ViewSwitcherBarComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewSwitcherBarShadowNode>;

} // namespace rngtk
