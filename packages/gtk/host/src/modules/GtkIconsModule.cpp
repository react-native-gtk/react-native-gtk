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
using namespace facebook::react;

namespace {

// Registers the GResource in base64 once for each icon: an app that reloads
// asks again. On JavaScript's thread, so that the icon is there for what mounts
// next.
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

jsi::Value invokeRegister(
    jsi::Runtime& rt,
    TurboModule& /*module*/,
    const jsi::Value* args,
    size_t /*count*/) {
  registerResource(
      args[0].asString(rt).utf8(rt), args[1].asString(rt).utf8(rt));
  return jsi::Value::undefined();
}

jsi::Value invokeAddToTheme(
    jsi::Runtime& rt,
    TurboModule& /*module*/,
    const jsi::Value* args,
    size_t /*count*/) {
  const std::string name = args[0].asString(rt).utf8(rt);
  registerResource(name, args[1].asString(rt).utf8(rt));
  updateIconTheme(name);
  return jsi::Value::undefined();
}

jsi::Value invokeGetConstants(
    jsi::Runtime& rt,
    TurboModule& module,
    const jsi::Value* /*args*/,
    size_t /*count*/) {
  jsi::Object constants(rt);
  constants.setProperty(
      rt,
      "normalIconSize",
      static_cast<double>(
          static_cast<GtkIconsModule&>(module).normalIconSize()));
  return constants;
}

} // namespace

GtkIconsModule::GtkIconsModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    float normalIconSize)
    : TurboModule(kModuleName, std::move(jsInvoker)),
      normalIconSize_(normalIconSize) {
  methodMap_["register"] = MethodMetadata{2, invokeRegister};
  methodMap_["addToTheme"] = MethodMetadata{2, invokeAddToTheme};
  methodMap_["getConstants"] = MethodMetadata{0, invokeGetConstants};
}

} // namespace rngtk
