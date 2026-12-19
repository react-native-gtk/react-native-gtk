#include "modules/AppearanceModule.h"

#include "runtime/MainThread.h"

#include <adwaita.h>
#include <glog/logging.h>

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
  const auto scheme = colorScheme == "unspecified" ? ADW_COLOR_SCHEME_DEFAULT
      : colorScheme == "dark"                      ? ADW_COLOR_SCHEME_FORCE_DARK
                              : ADW_COLOR_SCHEME_FORCE_LIGHT;
  // The style manager sets GTK's gtk-interface-color-scheme, which the
  // desktop settings hear of, and report. Never set it directly: the style
  // manager would not know.
  runOnMainThread([scheme] {
    adw_style_manager_set_color_scheme(adw_style_manager_get_default(), scheme);
  });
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
