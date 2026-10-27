#pragma once

#include "WindowState.h"
#include "images/ImageLoader.h"
#include "mounting/GtkMountingManager.h"

#include <gtk/gtk.h>
#include "modules/TurboModuleProvider.h"

#include <functional>
#include <memory>

namespace rngtk {

// Provides a React instance's platform modules, as iOS provides its core
// modules (CoreModulesPlugins): the modules that report the platform, the
// window, the app state, the color scheme and accessibility, Alert's and
// Linking's, the image
// loader, networking, WebSocket, Blob and FileReader modules, and React
// Native's observers. ReactHost adds the modules that belong to the instance,
// such as SourceCode's.
//
// `blobs` holds JavaScript's Blobs; `setColorScheme` is the application's
// hook, which Appearance.setColorScheme runs; `mountingManager` has the views
// AccessibilityInfo.setAccessibilityFocus focuses.
TurboModuleProvider createModuleProvider(
    std::shared_ptr<WindowState> windowState,
    std::weak_ptr<ImageLoader> imageLoader,
    std::shared_ptr<BlobStore> blobs,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme,
    std::weak_ptr<GtkMountingManager> mountingManager);

} // namespace rngtk
