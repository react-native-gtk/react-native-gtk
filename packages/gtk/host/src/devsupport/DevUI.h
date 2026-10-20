#pragma once

#include "AppWindow.h"

#include <gtk/gtk.h>
#include <react/devsupport/IDevUIDelegate.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// What React Native shows while developing, over the app, as Android's and
// iOS's dev support does: a banner while a bundle loads from Metro or
// DevLoadingView shows a message, and a bar with a Resume button while the
// debugger pauses the app. React Native calls it from several threads; it
// changes its widgets on the main thread.
class DevUI : public facebook::react::IDevUIDelegate,
              public std::enable_shared_from_this<DevUI> {
 public:
  // Adds its widgets over `window`'s surface. `devServer`, such as
  // localhost:8081, is where bundles load from. Call on the main thread.
  static std::shared_ptr<DevUI> create(
      AppWindow& window,
      std::string devServer);

  void showDownloadBundleProgress() override;
  void hideDownloadBundleProgress() override;
  void showLoadingView(
      const std::string& message,
      facebook::react::SharedColor textColor,
      facebook::react::SharedColor backgroundColor) override;
  void hideLoadingView() override;
  void showDebuggerOverlay(std::function<void()>&& resumeDebugger) override;
  void hideDebuggerOverlay() override;

  DevUI(const DevUI&) = delete;
  DevUI& operator=(const DevUI&) = delete;

 private:
  explicit DevUI(std::string devServer);

  // Runs `task` on the main thread, while this lasts.
  void runOnMain(std::function<void(DevUI&)> task);
  void showBanner(
      const std::string& message,
      facebook::react::SharedColor textColor,
      facebook::react::SharedColor backgroundColor);
  void hideBanner();

  std::string devServer_;
  // Main thread only.
  GtkWidget* banner_;
  GtkWidget* bannerLabel_;
  GtkWidget* debuggerBar_;
  std::function<void()> resumeDebugger_;
};

} // namespace rngtk
