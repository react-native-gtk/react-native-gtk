#pragma once

#include "WindowState.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace rngtk {

using namespace facebook::react;

// Reports the color scheme for Appearance and useColorScheme: the desktop's
// (GTK's gtk-interface-color-scheme), light unless dark is preferred, as on
// iOS. Sends appearanceChanged when it changes. setColorScheme overrides it
// for the app, and for GTK's own widgets in it, as iOS overrides its windows'
// interface style.
class AppearanceModule : public NativeAppearanceCxxSpec<AppearanceModule>,
                         public WindowState::Observer {
 public:
  AppearanceModule(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState)
      : NativeAppearanceCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)) {}

  std::string getColorScheme(facebook::jsi::Runtime& rt);
  void setColorScheme(
      facebook::jsi::Runtime& rt,
      const std::string& colorScheme);
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);

  void windowStateChanged(const WindowState& state) override;

 private:
  std::shared_ptr<const WindowState> windowState_;
  // What JavaScript has: read on its thread, changed on the main thread.
  std::mutex mutex_;
  std::optional<WindowState::ColorScheme> lastColorScheme_;
};

} // namespace rngtk
