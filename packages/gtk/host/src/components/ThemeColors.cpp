#include "components/ThemeColors.h"

#include <adwaita.h>
#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/renderer/graphics/PlatformColorParser.h>

#include <algorithm>
#include <optional>
#include <string>

namespace rngtk {

using namespace facebook::react;

namespace {

Color toColor(const GdkRGBA& color) {
  return hostPlatformColorFromComponents(
      {color.red, color.green, color.blue, color.alpha});
}

// The first of its names the theme has, or its fallback.
Color readColor(const ThemeColorRequest& request, ThemeVariant variant) {
  for (const auto& name : request.names) {
    if (const auto color = themeColor(name, variant)) {
      return toColor(*color);
    }
  }
  GdkRGBA fallback;
  if (!request.fallback.empty() &&
      gdk_rgba_parse(&fallback, request.fallback.c_str())) {
    return toColor(fallback);
  }
  const std::string name = request.names.empty() ? "" : request.names.front();
  if (request.fallback.empty()) {
    LOG(WARNING) << "PlatformColor: the theme has no color " << name
                 << ", and it has no fallback";
  } else {
    LOG(WARNING) << "PlatformColor: the theme has no color " << name
                 << ", and its fallback, " << request.fallback
                 << ", is no color";
  }
  return HostPlatformColor::UndefinedColor;
}

std::function<void()>& onChanged() {
  static std::function<void()> callback;
  return callback;
}

// How many colors have a value: those after are new.
size_t& readCount() {
  static size_t count = 0;
  return count;
}

guint& refreshSource() {
  static guint source = 0;
  return source;
}

// The variant the colors were last read in.
std::optional<size_t>& readVariant() {
  static std::optional<size_t> variant;
  return variant;
}

gboolean refreshNow(gpointer /*data*/) {
  refreshSource() = 0;
  const auto requests = ThemeColorRegistry::shared().requests();
  readCount() = std::max(readCount(), requests.size());
  const ThemeVariant variant = currentThemeVariant();
  // A new variant changes more than the colors, such as the placeholders'
  // opacity, even where the colors stay.
  bool changed = readVariant() != variant.index();
  readVariant() = variant.index();
  for (size_t index = 0; index < requests.size(); index++) {
    const Color value = readColor(requests[index], variant);
    auto& current = HostPlatformColor::themeColorValues[index];
    if (current.load(std::memory_order_relaxed) != value) {
      current.store(value, std::memory_order_relaxed);
      changed = true;
    }
  }
  if (changed && onChanged()) {
    onChanged()();
  }
  return G_SOURCE_REMOVE;
}

// Has the colors read again, once what changes the stylesheet with them has.
void refresh() {
  if (refreshSource() == 0) {
    refreshSource() = g_idle_add(refreshNow, nullptr);
  }
}

void onThemeChanged(
    GObject* /*source*/,
    GParamSpec* /*spec*/,
    gpointer /*data*/) {
  refresh();
}

} // namespace

ThemeVariant currentThemeVariant() {
  GtkInterfaceColorScheme colorScheme = GTK_INTERFACE_COLOR_SCHEME_DEFAULT;
  GtkInterfaceContrast contrast = GTK_INTERFACE_CONTRAST_NO_PREFERENCE;
  g_object_get(
      gtk_settings_get_default(),
      "gtk-interface-color-scheme",
      &colorScheme,
      "gtk-interface-contrast",
      &contrast,
      nullptr);
  return {
      .dark = colorScheme == GTK_INTERFACE_COLOR_SCHEME_DARK,
      .highContrast = contrast == GTK_INTERFACE_CONTRAST_MORE};
}

void startThemeColors(std::function<void()> changed) {
  onChanged() = std::move(changed);
  // The style manager sets the color scheme and the contrast in GTK's
  // settings, after its stylesheet's.
  GtkSettings* settings = gtk_settings_get_default();
  for (const char* signal :
       {"notify::gtk-interface-color-scheme",
        "notify::gtk-interface-contrast"}) {
    g_signal_connect(settings, signal, G_CALLBACK(onThemeChanged), nullptr);
  }
  // The accent the user picks.
  g_signal_connect(
      adw_style_manager_get_default(),
      "notify::accent-color",
      G_CALLBACK(onThemeChanged),
      nullptr);
}

void readNewThemeColors() {
  const size_t first = readCount();
  const auto requests = ThemeColorRegistry::shared().requestsFrom(first);
  const ThemeVariant variant = currentThemeVariant();
  for (size_t offset = 0; offset < requests.size(); offset++) {
    HostPlatformColor::themeColorValues[first + offset].store(
        readColor(requests[offset], variant), std::memory_order_relaxed);
  }
  readCount() = first + requests.size();
}

} // namespace rngtk
