#pragma once

#include "app/Windows.h"

#include <RNGtkSpec/RNGtkSpecJSI.h>
#include <React/Bridging.h>
#include <folly/dynamic.h>
#include <gtk/gtk.h>

#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace facebook::react {

using AppWindowState =
    NativeAppWindowWindowState<bool, bool, bool, double, double, double, bool>;

template <>
struct Bridging<AppWindowState>
    : NativeAppWindowWindowStateBridging<AppWindowState> {};

// The props as folly::dynamic: a jsi::Object first would take the whole
// options object, as bridging converts a value to what it constructs.
using AppWindowOpenOptions = NativeAppWindowOpenOptions<
    std::optional<folly::dynamic>,
    std::optional<std::string>,
    std::optional<double>,
    std::optional<double>,
    std::optional<bool>>;

template <>
struct Bridging<AppWindowOpenOptions>
    : NativeAppWindowOpenOptionsBridging<AppWindowOpenOptions> {};

} // namespace facebook::react

namespace rngtk {

// A window to open: the component it shows, as the app registered it with
// AppRegistry, with its initial props, and its title, size and title bar, or
// the app's.
struct WindowOptions {
  std::string moduleName;
  folly::dynamic initialProps = folly::dynamic::object();
  std::string title;
  std::optional<int> width;
  std::optional<int> height;
  std::optional<bool> titleBar;
};

// The app's windows, as `packages/gtk/src/NativeAppWindow` has them: opening
// one, and, for each by its root tag, its title, closing it as its close
// button does, and making it full screen, maximized or minimized, and its
// state, which it sends as appWindowStateDidChange as it changes, or null once
// the window closes; and ending the app. Its calls touch the windows on the
// main thread.
class AppWindowModule
    : public facebook::react::NativeAppWindowCxxSpec<AppWindowModule>,
      public Windows::Observer {
 public:
  // Where the host's context container holds what opens a window, as an
  // OpenWindow, and what ends the app, as a std::function<void()>, which
  // closes the windows first. Both run on the main thread.
  using OpenWindow =
      std::function<facebook::react::SurfaceId(const WindowOptions& options)>;
  static constexpr char kOpenWindowKey[] = "RNGtkOpenWindow";
  static constexpr char kQuitKey[] = "RNGtkQuitApp";

  AppWindowModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<const Windows> windows,
      OpenWindow openWindow,
      std::function<void()> quit)
      : NativeAppWindowCxxSpec(std::move(jsInvoker)),
        windows_(std::move(windows)),
        openWindow_(std::move(openWindow)),
        quit_(std::move(quit)) {}

  facebook::react::AsyncPromise<int> open(
      facebook::jsi::Runtime& rt,
      std::string moduleName,
      facebook::react::AppWindowOpenOptions options);
  std::optional<facebook::react::AppWindowState> getState(
      facebook::jsi::Runtime& rt,
      int rootTag);
  void
  setTitle(facebook::jsi::Runtime& rt, int rootTag, const std::string& title);
  void close(facebook::jsi::Runtime& rt, int rootTag);
  void quit(facebook::jsi::Runtime& rt);
  void setFullscreen(facebook::jsi::Runtime& rt, int rootTag, bool fullscreen);
  void maximize(facebook::jsi::Runtime& rt, int rootTag);
  void unmaximize(facebook::jsi::Runtime& rt, int rootTag);
  void minimize(facebook::jsi::Runtime& rt, int rootTag);

  void windowsChanged(const Windows& windows) override;

 private:
  // Runs `change` on the window `rootTag`, on the main thread, if it is
  // open.
  void changeWindow(int rootTag, std::function<void(GtkWindow*)> change);

  std::shared_ptr<const Windows> windows_;
  OpenWindow openWindow_;
  std::function<void()> quit_;
  // What JavaScript last had of each window: read on its thread, changed on
  // the main thread.
  std::mutex mutex_;
  std::map<facebook::react::SurfaceId, facebook::react::AppWindowState>
      lastStates_;
};

} // namespace rngtk
