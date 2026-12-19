#pragma once

#include <RNGtkWidgetsSpec/RNGtkWidgetsSpecJSI.h>

#include <memory>
#include <string>

namespace rngtk::widgets {

using Fonts = facebook::react::
    NativeFontsFonts<double, std::string, double, std::string, double>;

} // namespace rngtk::widgets

template <>
struct facebook::react::Bridging<rngtk::widgets::Fonts>
    : facebook::react::NativeFontsFontsBridging<rngtk::widgets::Fonts> {};

namespace rngtk::widgets {

// The desktop's fonts, as libadwaita's stylesheet sets them: GTK's interface
// font, and the style manager's document and monospace fonts. Read on the
// main thread.
Fonts readFonts();

// src/NativeFonts.ts: the fonts the app started with, for Text's variants.
class FontsModule : public facebook::react::NativeFontsCxxSpec<FontsModule> {
 public:
  FontsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      Fonts fonts)
      : NativeFontsCxxSpec(std::move(jsInvoker)), fonts_(std::move(fonts)) {}

  Fonts getConstants(facebook::jsi::Runtime& /*rt*/) {
    return fonts_;
  }

 private:
  const Fonts fonts_;
};

} // namespace rngtk::widgets
