#pragma once

#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char SwitchRowComponentName[] = "AdwSwitchRow";

// Lays out a SwitchRow at the size GTK gave its AdwSwitchRow, in the list
// that holds it: as wide as the list, as tall as libadwaita makes it.
using SwitchRowShadowNode = SizedByGtkShadowNode<
    SwitchRowComponentName,
    facebook::react::AdwSwitchRowProps,
    facebook::react::AdwSwitchRowEventEmitter>;

using SwitchRowComponentDescriptor =
    SizedByGtkComponentDescriptor<SwitchRowShadowNode>;

} // namespace rngtk::widgets
