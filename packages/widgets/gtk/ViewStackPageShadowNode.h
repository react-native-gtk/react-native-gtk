#pragma once

#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char ViewStackPageComponentName[] = "AdwViewStackPage";

// Lays out a view stack's page at the size GTK gave it, as GTK, not Yoga,
// sizes the pages of a view stack.
using ViewStackPageShadowNode = SizedByGtkShadowNode<
    ViewStackPageComponentName,
    facebook::react::AdwViewStackPageProps,
    facebook::react::AdwViewStackPageEventEmitter>;

using ViewStackPageComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewStackPageShadowNode>;

} // namespace rngtk::widgets
