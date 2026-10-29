#pragma once

#include <ReactCommon/CallInvoker.h>
#include <ReactCommon/TurboModule.h>
#include <gtk/gtk.h>

#include <memory>

namespace rngtk {

// Where the host's context container holds the widget whose frame clock runs
// animations, as a GtkWidget*: the app's window, which outlives React Native.
inline constexpr char kAnimationWidgetKey[] = "RNGtkAnimationWidget";

// React Native's C++ Animated module, which runs animations that use the
// native driver on the main thread, as iOS's RCTAnimatedModuleProvider
// does: once per frame of `widget`'s frame clock while an animation runs, and
// not at all otherwise, so the clock of an idle app stays idle. Each React
// instance gets its own animated nodes, as a reload replaces the UI manager
// they update.
std::shared_ptr<facebook::react::TurboModule> createAnimatedModule(
    std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
    GtkWidget* widget);

} // namespace rngtk
