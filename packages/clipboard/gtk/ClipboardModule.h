#pragma once

#include <RNGtkClipboardSpec/RNGtkClipboardSpecJSI.h>
#include <React/Bridging.h>

#include <functional>
#include <memory>
#include <optional>
#include <string>

namespace facebook::react {

using ClipboardChange = NativeClipboardChange<bool>;

template <>
struct Bridging<ClipboardChange>
    : NativeClipboardChangeBridging<ClipboardChange> {};

} // namespace facebook::react

namespace rngtk::clipboard {

// What the module hears of the clipboard's changes, on the main thread:
// whether it holds text.
using ChangeListener = std::function<void(bool hasString)>;

// src/NativeClipboard.ts: the default display's GdkClipboard, on the main
// thread, and its changes, once JavaScript listens.
class ClipboardModule
    : public facebook::react::NativeClipboardCxxSpec<ClipboardModule> {
 public:
  explicit ClipboardModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);

  void setString(facebook::jsi::Runtime& rt, const std::string& text);
  facebook::react::AsyncPromise<std::optional<std::string>> getString(
      facebook::jsi::Runtime& rt);
  facebook::react::AsyncPromise<bool> hasString(facebook::jsi::Runtime& rt);
  void startListening(facebook::jsi::Runtime& rt);

 private:
  // What the clipboard's changes go to while the module lives: it emits
  // them on the JavaScript thread.
  std::shared_ptr<ChangeListener> listener_;
};

} // namespace rngtk::clipboard
