#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <react/bridging/Promise.h>

#include <memory>
#include <string>

namespace rngtk {

// React Native's Clipboard, on the display's GdkClipboard.
class ClipboardModule
    : public facebook::react::NativeClipboardCxxSpec<ClipboardModule> {
 public:
  explicit ClipboardModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeClipboardCxxSpec(std::move(jsInvoker)) {}

  facebook::jsi::Object getConstants(facebook::jsi::Runtime& rt);
  // Empty when the clipboard holds no text.
  facebook::react::AsyncPromise<std::string> getString(
      facebook::jsi::Runtime& rt);
  void setString(facebook::jsi::Runtime& rt, const std::string& content);
};

} // namespace rngtk
