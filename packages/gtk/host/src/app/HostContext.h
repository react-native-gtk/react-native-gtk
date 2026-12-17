#pragma once

#include "modules/GtkWindowModule.h"

#include <rngtk/Alert.h>

#include <React/Utils.h>
#include <gtk/gtk.h>

#include <functional>
#include <memory>

namespace rngtk {

class BlobStore;
class DesktopSettings;
class I18nUtil;
class ImageLoader;
class MemoryWarnings;
class OpenedUrls;

// What the host shares with React Native's C++ and with the core package's
// components and modules (CorePackage), as React Native's platforms share
// theirs.
struct HostContext {
  // The desktop's settings, which text takes its fonts from.
  std::shared_ptr<const DesktopSettings> desktopSettings;
  // The app's windows.
  std::shared_ptr<const Windows> windows;
  std::shared_ptr<ImageLoader> imageLoader;
  // The system's warnings that memory is low.
  std::shared_ptr<const MemoryWarnings> memoryWarnings;
  // JavaScript's Blobs.
  std::shared_ptr<BlobStore> blobs;
  // What the app is opened with.
  std::shared_ptr<OpenedUrls> openedUrls;
  // Whether the app lays out right to left.
  std::shared_ptr<I18nUtil> i18nUtil;
  // Opens a window, and ends the app (GtkWindowModule).
  GtkWindowModule::OpenWindow openWindow;
  std::function<void()> quit;
  // The application's hooks (ApplicationConfig).
  std::function<void(GtkInterfaceColorScheme)> setColorScheme;
  ShowAlert showAlert;
};

// A context container with what `context` holds, under the keys its users
// find it by. The mounting manager, which is created with it, adds itself.
std::shared_ptr<const facebook::react::ContextContainer> createContextContainer(
    const HostContext& context);

} // namespace rngtk
