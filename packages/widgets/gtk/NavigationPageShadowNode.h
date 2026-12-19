#pragma once

#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char NavigationPageComponentName[] = "AdwNavigationPage";

// Lays out a navigation view's page at the size GTK gave it, as GTK, not
// Yoga, sizes the pages of a navigation view.
using NavigationPageShadowNode = SizedByGtkShadowNode<
    NavigationPageComponentName,
    facebook::react::AdwNavigationPageProps,
    facebook::react::AdwNavigationPageEventEmitter>;

using NavigationPageComponentDescriptor =
    SizedByGtkComponentDescriptor<NavigationPageShadowNode>;

} // namespace rngtk::widgets
