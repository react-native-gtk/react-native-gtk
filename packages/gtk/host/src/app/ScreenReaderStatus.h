#pragma once

#include "app/DesktopSettings.h"

#include <gio/gio.h>

#include <memory>

namespace rngtk {

// Keeps the desktop settings' screenReaderEnabled current, as AT-SPI's status
// on the session bus reports it (org.a11y.Status), which the desktop sets
// while a screen reader such as Orca runs. Without a session bus, no screen
// reader runs. Main thread only.
class ScreenReaderStatus {
 public:
  explicit ScreenReaderStatus(std::shared_ptr<DesktopSettings> desktopSettings);
  ~ScreenReaderStatus();

  ScreenReaderStatus(const ScreenReaderStatus&) = delete;
  ScreenReaderStatus& operator=(const ScreenReaderStatus&) = delete;

 private:
  static void
  onProxyReady(GObject* source, GAsyncResult* result, gpointer self);
  static void onPropertiesChanged(
      GDBusProxy* proxy,
      GVariant* changed,
      GStrv invalidated,
      gpointer self);
  void update();

  std::shared_ptr<DesktopSettings> desktopSettings_;
  GCancellable* cancellable_;
  GDBusProxy* proxy_{nullptr};
};

} // namespace rngtk
