#pragma once

#include "app/DesktopSettings.h"

#include <gtk/gtk.h>

#include <memory>

namespace rngtk {

// Keeps the desktop settings current as GTK's settings change: the color
// scheme, animations and contrast, overlay scrolling, the text scaling, and
// the interface font and how GTK renders text. Main thread only.
class GtkSettingsWatch {
 public:
  explicit GtkSettingsWatch(std::shared_ptr<DesktopSettings> desktopSettings);
  ~GtkSettingsWatch();
  GtkSettingsWatch(const GtkSettingsWatch&) = delete;
  GtkSettingsWatch& operator=(const GtkSettingsWatch&) = delete;

 private:
  void updateColorScheme();
  void updateAccessibility();
  void updateScrollbars();
  void updateFontScale();
  void updateFonts();

  GtkSettings* settings_;
  std::shared_ptr<DesktopSettings> desktopSettings_;
};

} // namespace rngtk
