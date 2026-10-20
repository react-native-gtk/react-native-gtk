#pragma once

#include "WindowState.h"

#include <gtk/gtk.h>
#include <react/io/IImageLoader.h>
#include <react/nativemodule/TurboModuleProvider.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// Provides the host's native modules, which React Native consults before
// ReactCxxPlatform's own, as iOS provides its core modules
// (CoreModulesPlugins): the modules that report the platform, the window, the
// app state and the color scheme, Alert's and Linking's, and ReactCxxPlatform's
// image loader and source code modules with the host's loader and bundle.
//
// `bundleUri` is the URI of the bundle file the app runs, or empty when it
// comes from Metro. `setColorScheme` is the application's hook, which
// Appearance.setColorScheme runs.
facebook::react::TurboModuleProvider createModuleProvider(
    std::shared_ptr<WindowState> windowState,
    std::weak_ptr<facebook::react::IImageLoader> imageLoader,
    std::string bundleUri,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme);

} // namespace rngtk
