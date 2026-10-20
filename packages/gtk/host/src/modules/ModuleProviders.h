#pragma once

#include "WindowState.h"

#include <gtk/gtk.h>
#include <react/io/IImageLoader.h>
#include <react/nativemodule/TurboModuleProvider.h>

#include <functional>
#include <memory>

namespace rngtk {

// Provides the host's platform modules, as iOS provides its core modules
// (CoreModulesPlugins): the modules that report the platform, the window, the
// app state and the color scheme, Alert's and Linking's, the image loader,
// networking and WebSocket modules with the host's loader and clients, and
// React Native's observers. ReactHost adds the modules that belong to the
// instance, such as SourceCode's.
//
// `setColorScheme` is the application's hook, which Appearance.setColorScheme
// runs.
facebook::react::TurboModuleProvider createModuleProvider(
    std::shared_ptr<WindowState> windowState,
    std::weak_ptr<facebook::react::IImageLoader> imageLoader,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme);

} // namespace rngtk
