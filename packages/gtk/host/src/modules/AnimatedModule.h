#pragma once

#include "app/Windows.h"

#include <ReactCommon/CallInvoker.h>
#include <ReactCommon/TurboModule.h>

#include <memory>

namespace rngtk {

// React Native's C++ Animated module, which runs animations that use the
// native driver on the main thread, as iOS's RCTAnimatedModuleProvider
// does: once per frame of the active window's frame clock while an animation
// runs, and not at all otherwise, so the clock of an idle app stays idle.
// Each React instance gets its own animated nodes, as a reload replaces the
// UI manager they update.
std::shared_ptr<facebook::react::TurboModule> createAnimatedModule(
    std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
    std::shared_ptr<const Windows> windows);

} // namespace rngtk
