#pragma once

#include "modules/I18nUtil.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <optional>
#include <string>

namespace facebook::react {

using I18nManagerConstants = NativeI18nManagerI18nManagerConstants<
    bool,
    bool,
    std::optional<std::string>>;

template <>
struct Bridging<I18nManagerConstants>
    : NativeI18nManagerI18nManagerConstantsBridging<I18nManagerConstants> {};

} // namespace facebook::react

namespace rngtk {

// React Native's I18nManager. Its localeIdentifier is the person's language,
// as Android's is: the first of GLib's g_get_language_names(), from LANGUAGE,
// LC_ALL, LC_MESSAGES or LANG, without its codeset and modifier, such as
// "de_DE" for de_DE.UTF-8. There is none in the C or POSIX locale. isRTL is
// how the React instance lays out, and allowRTL, forceRTL and
// swapLeftAndRightInRTL change how the next one does (I18nUtil).
class I18nManagerModule
    : public facebook::react::NativeI18nManagerCxxSpec<I18nManagerModule> {
 public:
  I18nManagerModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<I18nUtil> i18nUtil,
      I18nUtil::Layout layout)
      : NativeI18nManagerCxxSpec(std::move(jsInvoker)),
        i18nUtil_(std::move(i18nUtil)),
        layout_(layout) {}

  facebook::react::I18nManagerConstants getConstants(
      facebook::jsi::Runtime& rt);
  void allowRTL(facebook::jsi::Runtime& /*rt*/, bool allowRTL) {
    i18nUtil_->allowRTL(allowRTL);
  }
  void forceRTL(facebook::jsi::Runtime& /*rt*/, bool forceRTL) {
    i18nUtil_->forceRTL(forceRTL);
  }
  void swapLeftAndRightInRTL(facebook::jsi::Runtime& /*rt*/, bool flipStyles) {
    i18nUtil_->swapLeftAndRightInRTL(flipStyles);
  }

 private:
  std::shared_ptr<I18nUtil> i18nUtil_;
  const I18nUtil::Layout layout_;
};

} // namespace rngtk
