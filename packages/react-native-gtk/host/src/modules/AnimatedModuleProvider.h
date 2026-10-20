#pragma once

#include <gtk/gtk.h>
#include <react/nativemodule/TurboModuleProvider.h>

namespace rngtk {

// Provides React Native's C++ Animated module, which runs animations that use
// the native driver on the main thread, as iOS's RCTAnimatedModuleProvider
// does: once per frame of `widget`'s frame clock while an animation runs, and
// not at all otherwise, so the clock of an idle app stays idle. Each React
// instance gets its own animated nodes, as a reload replaces the UI manager
// they update. `widget` must outlive React Native.
facebook::react::TurboModuleProvider createAnimatedModuleProvider(
    GtkWidget* widget);

} // namespace rngtk
