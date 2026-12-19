#pragma once

#include "app/DesktopSettings.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace rngtk {

// Reports the color scheme for Appearance and useColorScheme: the desktop's
// (GTK's gtk-interface-color-scheme), light unless dark is preferred, as on
// iOS. Sends appearanceChanged when it changes. setColorScheme overrides it
// for the app, and for its widgets, as iOS overrides its windows' interface
// style, through libadwaita's style manager, which sets GTK's setting.
class AppearanceModule
    : public facebook::react::NativeAppearanceCxxSpec<AppearanceModule>,
      public DesktopSettings::Observer {
 public:
  AppearanceModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const DesktopSettings> desktopSettings)
      : NativeAppearanceCxxSpec(std::move(jsInvoker)),
        desktopSettings_(std::move(desktopSettings)) {}

  std::string getColorScheme(facebook::jsi::Runtime& rt);
  void setColorScheme(
      facebook::jsi::Runtime& rt,
      const std::string& colorScheme);
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);

  void desktopSettingsChanged(const DesktopSettings& settings) override;

 private:
  std::shared_ptr<const DesktopSettings> desktopSettings_;
  // What JavaScript has: read on its thread, changed on the main thread.
  std::mutex mutex_;
  std::optional<DesktopSettings::ColorScheme> lastColorScheme_;
};

} // namespace rngtk
