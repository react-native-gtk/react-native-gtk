#include <rngtk/ThemeColors.h>

#include <rngtk/WidgetStyle.h>

#include <glog/logging.h>
#include <gtk/gtk.h>
#include <react/renderer/graphics/PlatformColorParser.h>

#include <algorithm>
#include <string>
#include <string_view>
#include <unordered_map>

namespace rngtk {

using namespace facebook::react;

namespace {

// What a name is without libadwaita, whose stylesheet has the variables: GTK's
// own theme has these colors, under other names.
const std::unordered_map<std::string_view, std::string_view>& gtkThemeColors() {
  static const std::unordered_map<std::string_view, std::string_view> colors{
      {"window-bg-color", "@theme_bg_color"},
      {"window-fg-color", "@theme_fg_color"},
      {"view-bg-color", "@theme_base_color"},
      {"view-fg-color", "@theme_text_color"},
      {"accent-bg-color", "@theme_selected_bg_color"},
      {"accent-fg-color", "@theme_selected_fg_color"},
      {"accent-color", "@theme_selected_bg_color"},
      {"success-color", "@success_color"},
      {"warning-color", "@warning_color"},
      {"error-color", "@error_color"},
  };
  return colors;
}

// A value no theme has, to tell a color it doesn't have.
constexpr char kMissing[] = "rgb(1,2,3)";

std::string cssFor(const ThemeColorRequest& request) {
  std::string css =
      request.fallback.empty() ? std::string(kMissing) : request.fallback;
  for (auto name = request.names.rbegin(); name != request.names.rend();
       ++name) {
    const auto gtkColor = gtkThemeColors().find(*name);
    if (gtkColor != gtkThemeColors().end()) {
      css = std::string(gtkColor->second);
    }
    css = "var(--" + *name + ", " + css + ")";
  }
  return css;
}

std::string styleFor(const ThemeColorRequest& request) {
  return std::string(kWidgetStyleSelector) + " { color: " + cssFor(request) +
      "; }";
}

// The color in the stylesheet now: of a widget of its own, which no window
// needs to have.
Color readColor(const ThemeColorRequest& request) {
  static GtkWidget* widget = g_object_ref_sink(gtk_label_new(nullptr));
  setWidgetStyle(widget, styleFor(request));
  GdkRGBA color;
  gtk_widget_get_color(widget, &color);
  // A color libadwaita derives in oklab may fall outside sRGB, beyond 0 to 1.
  const Color value = hostPlatformColorFromComponents(
      {std::clamp(color.red, 0.0f, 1.0f),
       std::clamp(color.green, 0.0f, 1.0f),
       std::clamp(color.blue, 0.0f, 1.0f),
       std::clamp(color.alpha, 0.0f, 1.0f)});
  if (value == hostPlatformColorFromRGBA(1, 2, 3, 255)) {
    LOG(WARNING) << "PlatformColor: the theme has no color "
                 << (request.names.empty() ? "" : request.names.front())
                 << ", and it has no fallback";
    return HostPlatformColor::UndefinedColor;
  }
  return value;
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

gboolean refreshNow(gpointer /*data*/) {
  refreshSource() = 0;
  const auto requests = ThemeColorRegistry::shared().requests();
  readCount() = std::max(readCount(), requests.size());
  bool changed = false;
  for (size_t index = 0; index < requests.size(); index++) {
    const Color value = readColor(requests[index]);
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

void onSettingChanged(
    GtkSettings* /*settings*/,
    GParamSpec* /*spec*/,
    gpointer /*data*/) {
  refreshThemeColors();
}

} // namespace

void startThemeColors(std::function<void()> changed) {
  onChanged() = std::move(changed);
  GtkSettings* settings = gtk_settings_get_default();
  for (const char* signal :
       {"notify::gtk-theme-name",
        "notify::gtk-interface-color-scheme",
        "notify::gtk-interface-contrast"}) {
    g_signal_connect(settings, signal, G_CALLBACK(onSettingChanged), nullptr);
  }
}

void readNewThemeColors() {
  const size_t first = readCount();
  const auto requests = ThemeColorRegistry::shared().requestsFrom(first);
  for (size_t offset = 0; offset < requests.size(); offset++) {
    HostPlatformColor::themeColorValues[first + offset].store(
        readColor(requests[offset]), std::memory_order_relaxed);
  }
  readCount() = first + requests.size();
}

void refreshThemeColors() {
  // After what changes the stylesheet with it.
  if (refreshSource() == 0) {
    refreshSource() = g_idle_add(refreshNow, nullptr);
  }
}

} // namespace rngtk
