#include "app/GtkSettingsWatch.h"

#include "app/ReducedMotion.h"

#include <pango/pangocairo.h>

#include <string>

namespace rngtk {

using facebook::react::FontRendering;

namespace {

// What each setting changes.
struct Watched {
  const char* property;
  void (GtkSettingsWatch::*update)();
};

// The family of GTK's interface font, for text that sets no fontFamily.
std::string interfaceFontFamily(GtkSettings* settings) {
  g_autofree gchar* fontName = nullptr;
  g_object_get(settings, "gtk-font-name", &fontName, nullptr);
  g_autoptr(PangoFontDescription) description =
      pango_font_description_from_string(fontName != nullptr ? fontName : "");
  const char* family = pango_font_description_get_family(description);
  return family != nullptr ? family : "Sans";
}

// How GTK renders its widgets' text, from a Pango context GTK sets up for a
// widget as it does each one's, from its settings as they are now.
FontRendering fontRendering() {
  g_autoptr(GtkWidget) label =
      GTK_WIDGET(g_object_ref_sink(gtk_label_new(nullptr)));
  g_autoptr(PangoContext) context = gtk_widget_create_pango_context(label);
  const cairo_font_options_t* options =
      pango_cairo_context_get_font_options(context);
  return {
      .options = options != nullptr
          ? std::shared_ptr<const cairo_font_options_t>(
                cairo_font_options_copy(options), cairo_font_options_destroy)
          : nullptr,
      .roundGlyphPositions =
          pango_context_get_round_glyph_positions(context) != FALSE,
  };
}

} // namespace

GtkSettingsWatch::GtkSettingsWatch(
    std::shared_ptr<DesktopSettings> desktopSettings)
    : settings_(gtk_settings_get_default()),
      desktopSettings_(std::move(desktopSettings)) {
  static constexpr Watched kWatched[] = {
      {"gtk-interface-color-scheme", &GtkSettingsWatch::updateColorScheme},
      {"gtk-enable-animations", &GtkSettingsWatch::updateAccessibility},
      {"gtk-interface-reduced-motion", &GtkSettingsWatch::updateAccessibility},
      {"gtk-interface-contrast", &GtkSettingsWatch::updateAccessibility},
      {"gtk-overlay-scrolling", &GtkSettingsWatch::updateScrollbars},
      {"gtk-xft-dpi", &GtkSettingsWatch::updateFontScale},
      // GTK's font, and what it renders text with: automatically, or as the
      // rest say.
      {"gtk-font-name", &GtkSettingsWatch::updateFonts},
      {"gtk-font-rendering", &GtkSettingsWatch::updateFonts},
      {"gtk-hint-font-metrics", &GtkSettingsWatch::updateFonts},
      {"gtk-xft-antialias", &GtkSettingsWatch::updateFonts},
      {"gtk-xft-hinting", &GtkSettingsWatch::updateFonts},
      {"gtk-xft-hintstyle", &GtkSettingsWatch::updateFonts},
      {"gtk-xft-rgba", &GtkSettingsWatch::updateFonts},
      // The installed fonts changed, which GTK reloads.
      {"gtk-fontconfig-timestamp", &GtkSettingsWatch::updateFonts},
  };
  for (const auto& watched : kWatched) {
    const std::string signal = std::string("notify::") + watched.property;
    g_signal_connect(
        settings_,
        signal.c_str(),
        G_CALLBACK(
            +[](GObject* /*settings*/, GParamSpec* property, gpointer self) {
              for (const auto& each : kWatched) {
                if (g_strcmp0(each.property, property->name) == 0) {
                  (static_cast<GtkSettingsWatch*>(self)->*each.update)();
                  return;
                }
              }
            }),
        this);
  }
  // Before JavaScript reads Appearance and AccessibilityInfo, as the bundle
  // loads, and lays out its first text and ScrollViews.
  updateColorScheme();
  updateAccessibility();
  updateScrollbars();
  updateFontScale();
  updateFonts();
}

GtkSettingsWatch::~GtkSettingsWatch() {
  g_signal_handlers_disconnect_by_data(settings_, this);
}

// The desktop's preference, or the app's choice (Appearance.setColorScheme).
void GtkSettingsWatch::updateColorScheme() {
  GtkInterfaceColorScheme colorScheme = GTK_INTERFACE_COLOR_SCHEME_DEFAULT;
  g_object_get(settings_, "gtk-interface-color-scheme", &colorScheme, nullptr);
  desktopSettings_->setColorScheme(
      colorScheme == GTK_INTERFACE_COLOR_SCHEME_DARK
          ? DesktopSettings::ColorScheme::Dark
          : DesktopSettings::ColorScheme::Light);
}

void GtkSettingsWatch::updateAccessibility() {
  GtkInterfaceContrast contrast = GTK_INTERFACE_CONTRAST_NO_PREFERENCE;
  g_object_get(settings_, "gtk-interface-contrast", &contrast, nullptr);
  auto accessibility = desktopSettings_->accessibility();
  accessibility.reduceMotion = prefersReducedMotion(settings_);
  accessibility.highContrast = contrast == GTK_INTERFACE_CONTRAST_MORE;
  desktopSettings_->setAccessibility(accessibility);
}

// As a new scrolled window measures them, unless they overlay its child: at
// their minimum size, which it gives them.
void GtkSettingsWatch::updateScrollbars() {
  gboolean overlayScrolling = TRUE;
  g_object_get(settings_, "gtk-overlay-scrolling", &overlayScrolling, nullptr);
  if (overlayScrolling != FALSE) {
    desktopSettings_->setScrollbars({});
    return;
  }
  g_autoptr(GtkWidget) scrolledWindow =
      GTK_WIDGET(g_object_ref_sink(gtk_scrolled_window_new()));
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      gtk_scrolled_window_get_vscrollbar(GTK_SCROLLED_WINDOW(scrolledWindow)),
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      &width,
      nullptr,
      nullptr,
      nullptr);
  gtk_widget_measure(
      gtk_scrolled_window_get_hscrollbar(GTK_SCROLLED_WINDOW(scrolledWindow)),
      GTK_ORIENTATION_VERTICAL,
      -1,
      &height,
      nullptr,
      nullptr,
      nullptr);
  desktopSettings_->setScrollbars(
      {.width = static_cast<facebook::react::Float>(width),
       .height = static_cast<facebook::react::Float>(height)});
}

// GTK scales text through its font resolution: 96 dots per inch, in 1024ths,
// is no scaling. -1 is the default.
void GtkSettingsWatch::updateFontScale() {
  int dpi = -1;
  g_object_get(settings_, "gtk-xft-dpi", &dpi, nullptr);
  desktopSettings_->setFontScale(
      dpi > 0 ? static_cast<float>(dpi) / (96 * 1024) : 1);
}

void GtkSettingsWatch::updateFonts() {
  guint fontconfigTimestamp = 0;
  g_object_get(
      settings_, "gtk-fontconfig-timestamp", &fontconfigTimestamp, nullptr);
  desktopSettings_->setFonts(
      interfaceFontFamily(settings_), fontRendering(), fontconfigTimestamp);
}

} // namespace rngtk
