#include "modules/AppearanceModule.h"

#include "runtime/MainThread.h"

#include <glog/logging.h>
#include <gtk/gtk.h>

namespace rngtk {

namespace {

std::string colorSchemeName(DesktopSettings::ColorScheme colorScheme) {
  return colorScheme == DesktopSettings::ColorScheme::Dark ? "dark" : "light";
}

} // namespace

std::string AppearanceModule::getColorScheme(facebook::jsi::Runtime& /*rt*/) {
  const auto colorScheme = desktopSettings_->colorScheme();
  {
    std::scoped_lock lock(mutex_);
    lastColorScheme_ = colorScheme;
  }
  return colorSchemeName(colorScheme);
}

void AppearanceModule::setColorScheme(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& colorScheme) {
  if (colorScheme != "light" && colorScheme != "dark" &&
      colorScheme != "unspecified") {
    LOG(WARNING) << "Unknown color scheme " << colorScheme;
    return;
  }
  const auto scheme = colorScheme == "unspecified"
      ? GTK_INTERFACE_COLOR_SCHEME_DEFAULT
      : colorScheme == "dark" ? GTK_INTERFACE_COLOR_SCHEME_DARK
                              : GTK_INTERFACE_COLOR_SCHEME_LIGHT;
  // The desktop settings hear of the change to GTK's setting, and report it.
  runOnMainThread([setAppColorScheme = setAppColorScheme_, scheme] {
    setAppColorScheme(scheme);
  });
}

void setGtkColorScheme(GtkInterfaceColorScheme colorScheme) {
  GtkSettings* settings = gtk_settings_get_default();
  if (colorScheme == GTK_INTERFACE_COLOR_SCHEME_DEFAULT) {
    gtk_settings_reset_property(settings, "gtk-interface-color-scheme");
  } else {
    g_object_set(settings, "gtk-interface-color-scheme", colorScheme, nullptr);
  }
}

// JavaScript's listeners are its own; events go to all of them.
void AppearanceModule::addListener(
    facebook::jsi::Runtime& /*rt*/,
    const std::string& /*eventName*/) {}

void AppearanceModule::removeListeners(
    facebook::jsi::Runtime& /*rt*/,
    double /*count*/) {}

void AppearanceModule::desktopSettingsChanged(const DesktopSettings& settings) {
  const auto colorScheme = settings.colorScheme();
  {
    std::scoped_lock lock(mutex_);
    if (colorScheme == lastColorScheme_) {
      return;
    }
    lastColorScheme_ = colorScheme;
  }
  emitDeviceEvent(
      "appearanceChanged",
      [name = colorSchemeName(colorScheme)](
          facebook::jsi::Runtime& rt, std::vector<facebook::jsi::Value>& args) {
        facebook::jsi::Object preferences(rt);
        preferences.setProperty(
            rt, "colorScheme", facebook::jsi::String::createFromUtf8(rt, name));
        args.emplace_back(std::move(preferences));
      });
}

} // namespace rngtk
