#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk {

using namespace facebook::react;

extern const char ViewStackPageComponentName[];

// Lays out a view stack's page at the size GTK gave it, as GTK, not Yoga,
// sizes the pages of a view stack.
using ViewStackPageShadowNode = SizedByGtkShadowNode<
    ViewStackPageComponentName,
    AdwViewStackPageProps,
    AdwViewStackPageEventEmitter>;

using ViewStackPageComponentDescriptor =
    SizedByGtkComponentDescriptor<ViewStackPageShadowNode>;

} // namespace rngtk
