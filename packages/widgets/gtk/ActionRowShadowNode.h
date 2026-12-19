#pragma once

#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char ActionRowComponentName[] = "AdwActionRow";

// Lays out an ActionRow at the size GTK gave its AdwActionRow, in the list
// that holds it: as wide as the list, as tall as libadwaita makes it.
using ActionRowShadowNode = SizedByGtkShadowNode<
    ActionRowComponentName,
    facebook::react::AdwActionRowProps,
    facebook::react::AdwActionRowEventEmitter>;

using ActionRowComponentDescriptor =
    SizedByGtkComponentDescriptor<ActionRowShadowNode>;

} // namespace rngtk::widgets
