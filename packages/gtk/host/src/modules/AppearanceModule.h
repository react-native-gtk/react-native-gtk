#pragma once

#include "app/WindowState.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace rngtk {

// Reports the color scheme for Appearance and useColorScheme: the desktop's
// (GTK's gtk-interface-color-scheme), light unless dark is preferred, as on
// iOS. Sends appearanceChanged when it changes. setColorScheme overrides it
// for the app, and for GTK's own widgets in it, as iOS overrides its windows'
// interface style, through the application's hook (ApplicationConfig).
class AppearanceModule
    : public facebook::react::NativeAppearanceCxxSpec<AppearanceModule>,
      public WindowState::Observer {
 public:
  // Where the host's context container holds the application's hook that
  // sets the color scheme (ApplicationConfig::setColorScheme), as a
  // std::function<void(GtkInterfaceColorScheme)>.
  static constexpr char kSetColorSchemeKey[] = "RNGtkSetColorScheme";

  AppearanceModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState,
      std::function<void(GtkInterfaceColorScheme)> setAppColorScheme)
      : NativeAppearanceCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)),
        setAppColorScheme_(std::move(setAppColorScheme)) {}

  std::string getColorScheme(facebook::jsi::Runtime& rt);
  void setColorScheme(
      facebook::jsi::Runtime& rt,
      const std::string& colorScheme);
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);

  void windowStateChanged(const WindowState& state) override;

 private:
  std::shared_ptr<const WindowState> windowState_;
  // Runs on the main thread.
  std::function<void(GtkInterfaceColorScheme)> setAppColorScheme_;
  // What JavaScript has: read on its thread, changed on the main thread.
  std::mutex mutex_;
  std::optional<WindowState::ColorScheme> lastColorScheme_;
};

// Sets GTK's gtk-interface-color-scheme, so GTK's own widgets follow, or
// resets it to the desktop's for GTK_INTERFACE_COLOR_SCHEME_DEFAULT: what
// setColorScheme does unless a package sets the hook. Call on the main
// thread.
void setGtkColorScheme(GtkInterfaceColorScheme colorScheme);

} // namespace rngtk
