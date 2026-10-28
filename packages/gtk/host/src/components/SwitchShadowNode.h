#pragma once

#include <react/renderer/components/FBReactNativeSpec/EventEmitters.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>
#include <rngtk/SizedByGtk.h>

namespace rngtk {

extern const char SwitchComponentName[];

// A Switch measures as its GtkSwitch, as GTK measures it where it is: its
// margins in a header bar, which libadwaita gives it, included. Android and
// iOS have shadow nodes of their own too, which measure as their switches.
using SwitchShadowNode = SizedByGtkLeafShadowNode<
    SwitchComponentName,
    facebook::react::SwitchProps,
    facebook::react::SwitchEventEmitter>;

using SwitchComponentDescriptor =
    SizedByGtkComponentDescriptor<SwitchShadowNode>;

} // namespace rngtk
