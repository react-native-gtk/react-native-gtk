#pragma once

#include "devsupport/WeakWidget.h"

#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// What React Native shows while developing, over the app, as Android's and
// iOS's dev support does: bars in GTK's on-screen display style, centered
// below the header bar, one for a message, such as while a bundle loads from
// Metro, and one with a Resume button while the debugger pauses the app. It
// may be called from any thread; it changes its widgets on the main thread.
class DevUI : public std::enable_shared_from_this<DevUI> {
 public:
  // `devServer`, such as localhost:8081, is where bundles load from. Call
  // on the main thread.
  static std::shared_ptr<DevUI> create(std::string devServer);

  // Its widget, to show over the app's surface. Main thread only.
  WeakWidget::Ref widget() const;

  void showDownloadBundleProgress();
  void hideDownloadBundleProgress();
  // With `reload`, the message stays until it is closed, with a Reload
  // button, which runs `reload` on the main thread, as when Fast Refresh
  // disconnects and a reload reconnects it.
  void showLoadingView(
      const std::string& message,
      std::function<void()> reload);
  void hideLoadingView();
  // `resumeDebugger` runs on the main thread when the bar's Resume button is
  // pressed.
  void showDebuggerOverlay(std::function<void()> resumeDebugger);
  void hideDebuggerOverlay();

  DevUI(const DevUI&) = delete;
  DevUI& operator=(const DevUI&) = delete;

 private:
  struct Widgets {
    GtkWidget* bars;
    GtkWidget* messageBar;
    GtkWidget* message;
    GtkWidget* messageActions;
    GtkWidget* debuggerBar;
  };

  DevUI(std::string devServer, const Widgets& widgets);

  // Runs `task` on the main thread, while this lasts.
  void runOnMain(std::function<void(DevUI&)> task);
  void showMessage(const std::string& message, std::function<void()> reload);
  void hideMessage();
  // Shows the bars only while one of them is visible: an empty box would
  // still be in the window's accessibility tree.
  void setBarVisible(const WeakWidget& bar, bool visible);

  std::string devServer_;
  // Owned by the window they show over, and gone with it as the app ends:
  // JavaScript may still show a message then.
  WeakWidget bars_;
  WeakWidget messageBar_;
  WeakWidget message_;
  // Reload and Close.
  WeakWidget messageActions_;
  WeakWidget debuggerBar_;
  // Main thread only.
  std::function<void()> reload_;
  std::function<void()> resumeDebugger_;
};

} // namespace rngtk
