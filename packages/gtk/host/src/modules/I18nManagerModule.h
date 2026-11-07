#pragma once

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
// "de_DE" for de_DE.UTF-8. There is none in the C or POSIX locale. The host
// lays views out left to right, so isRTL is false, and allowRTL, forceRTL
// and swapLeftAndRightInRTL change nothing.
class I18nManagerModule
    : public facebook::react::NativeI18nManagerCxxSpec<I18nManagerModule> {
 public:
  explicit I18nManagerModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeI18nManagerCxxSpec(std::move(jsInvoker)) {}

  facebook::react::I18nManagerConstants getConstants(
      facebook::jsi::Runtime& rt);
  void allowRTL(facebook::jsi::Runtime& /*rt*/, bool /*allowRTL*/) {}
  void forceRTL(facebook::jsi::Runtime& /*rt*/, bool /*forceRTL*/) {}
  void swapLeftAndRightInRTL(
      facebook::jsi::Runtime& /*rt*/,
      bool /*flipStyles*/) {}
};

} // namespace rngtk
