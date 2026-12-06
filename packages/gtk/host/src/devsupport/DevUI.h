#pragma once

#include "devsupport/WeakWidget.h"

#include <gtk/gtk.h>
#include <react/renderer/graphics/Color.h>

#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace rngtk {

// What React Native shows while developing, over the app, as Android's and
// iOS's dev support does: a banner while a bundle loads from Metro or
// DevLoadingView shows a message, and a bar with a Resume button while the
// debugger pauses the app. It may be called from any thread; it changes its
// widgets on the main thread.
class DevUI : public std::enable_shared_from_this<DevUI> {
 public:
  // `devServer`, such as localhost:8081, is where bundles load from. Call
  // on the main thread.
  static std::shared_ptr<DevUI> create(std::string devServer);

  // Its widgets, to show over the app's surface. Main thread only.
  std::vector<WeakWidget::Ref> widgets() const;

  void showDownloadBundleProgress();
  void hideDownloadBundleProgress();
  // In DevLoadingView's colors, or GTK's on-screen display style without.
  void showLoadingView(
      const std::string& message,
      facebook::react::SharedColor textColor,
      facebook::react::SharedColor backgroundColor);
  void hideLoadingView();
  // `resumeDebugger` runs on the main thread when the bar's Resume button is
  // pressed.
  void showDebuggerOverlay(std::function<void()> resumeDebugger);
  void hideDebuggerOverlay();

  DevUI(const DevUI&) = delete;
  DevUI& operator=(const DevUI&) = delete;

 private:
  DevUI(
      std::string devServer,
      GtkWidget* banner,
      GtkWidget* bannerLabel,
      GtkWidget* debuggerBar);

  // Runs `task` on the main thread, while this lasts.
  void runOnMain(std::function<void(DevUI&)> task);
  void showBanner(
      const std::string& message,
      facebook::react::SharedColor textColor,
      facebook::react::SharedColor backgroundColor);
  void hideBanner();

  std::string devServer_;
  // The window's they show over, which go with it as the app ends:
  // JavaScript may still show a banner then.
  WeakWidget banner_;
  WeakWidget bannerLabel_;
  WeakWidget debuggerBar_;
  // Main thread only.
  std::function<void()> resumeDebugger_;
};

} // namespace rngtk
