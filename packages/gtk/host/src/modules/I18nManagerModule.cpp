#include "modules/I18nManagerModule.h"

#include <glib.h>

#include <string_view>

namespace rngtk {

using namespace facebook::react;

namespace {

// The person's language, as Android's Locale.toString() gives it: language
// and territory, such as "pt_BR".
std::optional<std::string> localeIdentifier() {
  const gchar* const* names = g_get_language_names();
  if (names[0] == nullptr) {
    return std::nullopt;
  }
  std::string_view name = names[0];
  name = name.substr(0, name.find_first_of(".@"));
  if (name.empty() || name == "C" || name == "POSIX") {
    return std::nullopt;
  }
  return std::string(name);
}

} // namespace

I18nManagerConstants I18nManagerModule::getConstants(
    facebook::jsi::Runtime& /*rt*/) {
  return I18nManagerConstants{
      .doLeftAndRightSwapInRTL = layout_.doLeftAndRightSwapInRTL,
      .isRTL = layout_.isRTL,
      .localeIdentifier = localeIdentifier(),
  };
}

} // namespace rngtk
