#include "modules/GtkIconsModule.h"

#include "components/SvgComponentView.h"
#include "runtime/MainThread.h"

#include <glog/logging.h>
#include <gtk/gtk.h>

#include <mutex>
#include <string>
#include <unordered_set>

namespace rngtk {

using namespace facebook;

namespace {

void registerResource(const std::string& name, const std::string& base64) {
  static std::mutex mutex;
  static std::unordered_set<std::string> registered;
  const std::lock_guard<std::mutex> lock(mutex);
  if (!registered.insert(name).second) {
    return;
  }
  gsize length = 0;
  guchar* data = g_base64_decode(base64.c_str(), &length);
  GBytes* bytes = g_bytes_new_take(data, length);
  GError* error = nullptr;
  GResource* resource = g_resource_new_from_data(bytes, &error);
  g_bytes_unref(bytes);
  if (resource == nullptr) {
    LOG(ERROR) << "Can't register the icon " << name << ": " << error->message;
    g_error_free(error);
    return;
  }
  g_resources_register(resource);
  g_resource_unref(resource);
}

// Has the icon theme look at the icons again, as it doesn't know of what's
// registered once it has read them. That has every themed icon looked up again,
// so only for an icon the theme doesn't have yet: components ask each render.
void updateIconTheme(const std::string& name) {
  static std::mutex mutex;
  static std::unordered_set<std::string> inTheme;
  {
    const std::lock_guard<std::mutex> lock(mutex);
    if (!inTheme.insert(name).second) {
      return;
    }
  }
  runOnMainThread([] {
    static bool added = false;
    GtkIconTheme* theme =
        gtk_icon_theme_get_for_display(gdk_display_get_default());
    if (!added) {
      added = true;
      gtk_icon_theme_add_resource_path(theme, kIconsResourcePath);
      return;
    }
    char** paths = gtk_icon_theme_get_resource_path(theme);
    gtk_icon_theme_set_resource_path(theme, paths);
    g_strfreev(paths);
  });
}

} // namespace

void GtkIconsModule::registerIcon(
    jsi::Runtime& /*rt*/,
    const std::string& name,
    const std::string& resource) {
  registerResource(name, resource);
}

void GtkIconsModule::addIconToTheme(
    jsi::Runtime& /*rt*/,
    const std::string& name,
    const std::string& resource) {
  registerResource(name, resource);
  updateIconTheme(name);
}

} // namespace rngtk
