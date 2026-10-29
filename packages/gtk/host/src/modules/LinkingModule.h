#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <react/bridging/Promise.h>

#include <optional>
#include <string>

namespace rngtk {

// Opens URLs for Linking with the app the desktop chooses, through GTK's
// GtkUriLauncher, which uses the OpenURI portal in a sandbox. Linking calls
// iOS's spec on GTK, so this implements it.
class LinkingModule
    : public facebook::react::NativeLinkingManagerCxxSpec<LinkingModule> {
 public:
  explicit LinkingModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeLinkingManagerCxxSpec(std::move(jsInvoker)) {}

  // Null: the host does not start apps from URLs yet.
  facebook::react::AsyncPromise<std::optional<std::string>> getInitialURL(
      facebook::jsi::Runtime& rt);
  facebook::react::AsyncPromise<bool> canOpenURL(
      facebook::jsi::Runtime& rt,
      const std::string& url);
  facebook::react::AsyncPromise<> openURL(
      facebook::jsi::Runtime& rt,
      const std::string& url);
  // Rejects: the desktop has no settings page for an app, as iOS and Android
  // do.
  facebook::react::AsyncPromise<> openSettings(facebook::jsi::Runtime& rt);
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);
};

} // namespace rngtk
