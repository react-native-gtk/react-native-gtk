#pragma once

#include "Options.h"
#include "WindowState.h"
#include "images/ImageLoader.h"
#include "mounting/GtkMountingManager.h"

#include <react/devsupport/IDevUIDelegate.h>
#include <react/renderer/scheduler/SurfaceDelegate.h>
#include <react/runtime/ReactHost.h>
#include <react/utils/ContextContainer.h>
#include <react/utils/RunLoopObserverManager.h>

#include <functional>
#include <memory>

namespace rngtk {

// Sets the feature flags the host needs. Call before anything reads a flag.
void overrideFeatureFlags();

// Holds what React Native's C++ needs from the host: the network clients,
// the default font and the image loader, and for the host's component views,
// the window state.
std::shared_ptr<const facebook::react::ContextContainer> createContextContainer(
    const std::shared_ptr<ImageLoader>& imageLoader,
    const std::shared_ptr<const WindowState>& windowState);

// Creates React Native's host for the app, as iOS's RCTReactNativeFactory
// does: configured to load the app from Metro or a bundle file, with the
// host's native modules, after `packageModules`, the packages'.
// Appearance.setColorScheme runs `setColorScheme`, and animations run on
// `window`'s frames. `devUI` and `logBox` show what React Native shows while
// developing, or are null in a release build.
std::unique_ptr<facebook::react::ReactHost> createReactHost(
    const Options& options,
    std::shared_ptr<WindowState> windowState,
    const std::shared_ptr<ImageLoader>& imageLoader,
    std::shared_ptr<const facebook::react::ContextContainer> contextContainer,
    std::shared_ptr<GtkMountingManager> mountingManager,
    std::shared_ptr<facebook::react::RunLoopObserverManager>
        runLoopObserverManager,
    facebook::react::TurboModuleProvider packageModules,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme,
    GtkWindow* window,
    std::shared_ptr<facebook::react::IDevUIDelegate> devUI,
    std::shared_ptr<facebook::react::SurfaceDelegate> logBox);

} // namespace rngtk
