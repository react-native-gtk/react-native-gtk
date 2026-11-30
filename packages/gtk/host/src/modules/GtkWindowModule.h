#pragma once

#include "app/WindowState.h"

#include <RNGtkSpec/RNGtkSpecJSI.h>
#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace facebook::react {

using GtkWindowState = NativeGtkWindowWindowState<bool, bool, bool>;

template <>
struct Bridging<GtkWindowState>
    : NativeGtkWindowWindowStateBridging<GtkWindowState> {};

} // namespace facebook::react

namespace rngtk {

// The app's window, as `packages/gtk/window/NativeGtkWindow` has it: its
// title, closing it as its close button does, ending the app, and making it
// full screen, maximized or minimized; and its state, from the window state,
// which it sends as gtkWindowStateDidChange as it changes. Its calls touch the
// window on the main thread.
class GtkWindowModule
    : public facebook::react::NativeGtkWindowCxxSpec<GtkWindowModule>,
      public WindowState::Observer {
 public:
  // Where the host's context container holds the window, as a GtkWindow*,
  // which outlives the React instance, and what ends the app, as a
  // std::function<void()>, which closes the window first.
  static constexpr char kWindowKey[] = "RNGtkAppWindow";
  static constexpr char kQuitKey[] = "RNGtkQuitApp";

  GtkWindowModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const WindowState> windowState,
      GtkWindow* window,
      std::function<void()> quit)
      : NativeGtkWindowCxxSpec(std::move(jsInvoker)),
        windowState_(std::move(windowState)),
        window_(window),
        quit_(std::move(quit)) {}

  facebook::react::GtkWindowState getState(facebook::jsi::Runtime& rt);
  void setTitle(facebook::jsi::Runtime& rt, const std::string& title);
  void close(facebook::jsi::Runtime& rt);
  void quit(facebook::jsi::Runtime& rt);
  void setFullscreen(facebook::jsi::Runtime& rt, bool fullscreen);
  void maximize(facebook::jsi::Runtime& rt);
  void unmaximize(facebook::jsi::Runtime& rt);
  void minimize(facebook::jsi::Runtime& rt);

  void windowStateChanged(const WindowState& state) override;

 private:
  // Runs `change` on the window, on the main thread.
  void changeWindow(std::function<void(GtkWindow*)> change);

  std::shared_ptr<const WindowState> windowState_;
  GtkWindow* const window_;
  std::function<void()> quit_;
  // What JavaScript last had: read on its thread, changed on the main thread.
  std::mutex mutex_;
  std::optional<facebook::react::GtkWindowState> lastState_;
};

} // namespace rngtk
