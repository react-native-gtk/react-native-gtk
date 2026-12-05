#pragma once

#include "app/OpenedUrls.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <react/bridging/Promise.h>

#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// Linking's: the URLs the app is opened with (OpenedUrls), the initial one
// and url events, as iOS's RCTLinkingManager gives them, and opening URLs
// with the app the desktop chooses, through GTK's GtkUriLauncher, which uses
// the OpenURI portal in a sandbox. Linking calls iOS's spec on GTK, so this
// implements it.
class LinkingModule
    : public facebook::react::NativeLinkingManagerCxxSpec<LinkingModule>,
      public OpenedUrls::Receiver,
      public std::enable_shared_from_this<LinkingModule> {
 public:
  LinkingModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<OpenedUrls> openedUrls)
      : NativeLinkingManagerCxxSpec(std::move(jsInvoker)),
        openedUrls_(std::move(openedUrls)) {}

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
  // JavaScript's first url listener makes the module OpenedUrls' receiver,
  // which then sends the URLs held until then, so a launch with several
  // files loses none.
  void addListener(facebook::jsi::Runtime& rt, const std::string& eventName);
  void removeListeners(facebook::jsi::Runtime& rt, double count);

  // Sends `url` events (`{url}`), as RCTLinkingManager does.
  void urlsOpened(std::vector<std::string> urls) override;

 private:
  std::shared_ptr<OpenedUrls> openedUrls_;
  // JavaScript thread.
  bool listening_{false};
};

} // namespace rngtk
