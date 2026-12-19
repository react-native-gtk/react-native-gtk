#pragma once

#include <react/renderer/components/RNGtkWidgetsSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkWidgetsSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk::widgets {

inline constexpr char PreferencesGroupComponentName[] = "AdwPreferencesGroup";

// Lays out a PreferencesGroup at the size GTK gives its AdwPreferencesGroup:
// where a preferences page places it, or, in a view, as tall as GTK measures
// it for the width it has.
using PreferencesGroupShadowNode = SizedByGtkShadowNode<
    PreferencesGroupComponentName,
    facebook::react::AdwPreferencesGroupProps,
    facebook::react::AdwPreferencesGroupEventEmitter>;

using PreferencesGroupComponentDescriptor =
    SizedByGtkComponentDescriptor<PreferencesGroupShadowNode>;

} // namespace rngtk::widgets
