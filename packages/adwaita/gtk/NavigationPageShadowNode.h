#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk {

using namespace facebook::react;

extern const char NavigationPageComponentName[];

// Lays out a navigation view's page at the size GTK gave it, as GTK, not
// Yoga, sizes the pages of a navigation view.
using NavigationPageShadowNode = SizedByGtkShadowNode<
    NavigationPageComponentName,
    AdwNavigationPageProps,
    AdwNavigationPageEventEmitter>;

using NavigationPageComponentDescriptor =
    SizedByGtkComponentDescriptor<NavigationPageShadowNode>;

} // namespace rngtk
