#pragma once

#include <RNGtkAdwaitaSpec/RNGtkAdwaitaSpecJSI.h>

#include <memory>
#include <string>

namespace facebook::react {

using AdwaitaFonts =
    NativeAdwaitaFontsFonts<double, std::string, double, std::string, double>;

template <>
struct Bridging<AdwaitaFonts> : NativeAdwaitaFontsFontsBridging<AdwaitaFonts> {
};

} // namespace facebook::react

namespace rngtk::adwaita {

// The desktop's fonts, as libadwaita's stylesheet sets them: GTK's interface
// font, and the style manager's document and monospace fonts. Read on the
// main thread.
facebook::react::AdwaitaFonts readFonts();

// src/NativeAdwaitaFonts.ts: the fonts the app started with, for Text's
// variants.
class AdwaitaFontsModule
    : public facebook::react::NativeAdwaitaFontsCxxSpec<AdwaitaFontsModule> {
 public:
  AdwaitaFontsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      facebook::react::AdwaitaFonts fonts)
      : NativeAdwaitaFontsCxxSpec(std::move(jsInvoker)),
        fonts_(std::move(fonts)) {}

  facebook::react::AdwaitaFonts getConstants(facebook::jsi::Runtime& /*rt*/) {
    return fonts_;
  }

 private:
  const facebook::react::AdwaitaFonts fonts_;
};

} // namespace rngtk::adwaita
