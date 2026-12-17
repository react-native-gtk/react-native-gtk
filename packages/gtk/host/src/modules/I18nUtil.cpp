#include "modules/I18nUtil.h"

#include <glog/logging.h>
#include <gtk/gtk.h>

#include <utility>

namespace rngtk {

namespace {

// Android's preferences' keys, in one group.
constexpr const char* kGroup = "I18nUtil";
constexpr const char* kAllowRTL = "allowRTL";
constexpr const char* kForceRTL = "forceRTL";
constexpr const char* kSwapLeftAndRightInRTL = "swapLeftAndRightInRTL";

} // namespace

I18nUtil::I18nUtil(std::string path)
    : path_(std::move(path)),
      isLanguageRTL_(gtk_get_locale_direction() == GTK_TEXT_DIR_RTL),
      keyFile_(g_key_file_new()) {
  // None until the app sets something.
  g_key_file_load_from_file(keyFile_, path_.c_str(), G_KEY_FILE_NONE, nullptr);
}

I18nUtil::~I18nUtil() {
  g_clear_pointer(&keyFile_, g_key_file_unref);
}

I18nUtil::Layout I18nUtil::layout() const {
  return Layout{
      .isRTL =
          get(kForceRTL, false) || (get(kAllowRTL, true) && isLanguageRTL_),
      .doLeftAndRightSwapInRTL = get(kSwapLeftAndRightInRTL, true)};
}

void I18nUtil::allowRTL(bool allow) {
  set(kAllowRTL, allow);
}

void I18nUtil::forceRTL(bool force) {
  set(kForceRTL, force);
}

void I18nUtil::swapLeftAndRightInRTL(bool swap) {
  set(kSwapLeftAndRightInRTL, swap);
}

bool I18nUtil::get(const char* key, bool defaultValue) const {
  std::scoped_lock lock(mutex_);
  g_autoptr(GError) error = nullptr;
  const bool value = g_key_file_get_boolean(keyFile_, kGroup, key, &error);
  return error == nullptr ? value : defaultValue;
}

void I18nUtil::set(const char* key, bool value) {
  std::scoped_lock lock(mutex_);
  g_autoptr(GError) error = nullptr;
  // Apps set the same each time they start, which writes nothing.
  if (g_key_file_get_boolean(keyFile_, kGroup, key, &error) ==
          static_cast<gboolean>(value) &&
      error == nullptr) {
    return;
  }
  g_clear_error(&error);
  g_key_file_set_boolean(keyFile_, kGroup, key, value);
  if (!g_key_file_save_to_file(keyFile_, path_.c_str(), &error)) {
    LOG(ERROR) << "Could not keep I18nManager's settings: " << error->message;
  }
}

} // namespace rngtk
