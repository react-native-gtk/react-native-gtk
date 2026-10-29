#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char HeaderBarComponentName[] = "AdwHeaderBar";

// Lays out a HeaderBar at the size GTK gave it: as tall as its AdwHeaderBar,
// as libadwaita styles it where it is and what it shows needs, and as wide
// as the toolbar view it is a bar of.
using HeaderBarShadowNode = SizedByGtkShadowNode<
    HeaderBarComponentName,
    facebook::react::AdwHeaderBarProps,
    facebook::react::AdwHeaderBarEventEmitter>;

using HeaderBarComponentDescriptor =
    SizedByGtkComponentDescriptor<HeaderBarShadowNode>;

} // namespace rngtk::adwaita
