#pragma once

#include <react/renderer/components/RNGtkAdwaitaSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::adwaita {

inline constexpr char ComboRowComponentName[] = "AdwComboRow";

// Lays out a ComboRow at the size GTK gave its AdwComboRow, in the list that
// holds it: as wide as the list, as tall as libadwaita makes it.
using ComboRowShadowNode = SizedByGtkShadowNode<
    ComboRowComponentName,
    facebook::react::AdwComboRowProps,
    facebook::react::AdwComboRowEventEmitter>;

using ComboRowComponentDescriptor =
    SizedByGtkComponentDescriptor<ComboRowShadowNode>;

} // namespace rngtk::adwaita
