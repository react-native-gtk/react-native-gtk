#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk {

using namespace facebook::react;

extern const char HeaderBarComponentName[];

// Lays out a HeaderBar at the size GTK gave it: as tall as its AdwHeaderBar,
// as libadwaita styles it where it is and what it shows needs, and as wide
// as the toolbar view it is a bar of.
using HeaderBarShadowNode = SizedByGtkShadowNode<
    HeaderBarComponentName,
    AdwHeaderBarProps,
    AdwHeaderBarEventEmitter>;

using HeaderBarComponentDescriptor =
    SizedByGtkComponentDescriptor<HeaderBarShadowNode>;

} // namespace rngtk
