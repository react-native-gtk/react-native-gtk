#pragma once

#include <RNGtkSpec/RNGtkSpecJSI.h>

#include <memory>
#include <string>

namespace facebook::react {

using GtkIconsConstants = NativeGtkIconsConstants<double>;

template <>
struct Bridging<GtkIconsConstants>
    : NativeGtkIconsConstantsBridging<GtkIconsConstants> {};

} // namespace facebook::react

namespace rngtk {

// Icons given as compiled GResources, from memory, so that Svg shows them by
// name, and what takes only an icon's name, such as libadwaita's view
// switchers, finds them in the icon theme; and the theme's normal icon size,
// which icons take without one of their own. `packages/gtk/svg/NativeGtkIcons`
// is its spec, which React Native's specs have no counterpart for.
class GtkIconsModule
    : public facebook::react::NativeGtkIconsCxxSpec<GtkIconsModule> {
 public:
  GtkIconsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      float normalIconSize)
      : NativeGtkIconsCxxSpec(std::move(jsInvoker)),
        normalIconSize_(normalIconSize) {}

  facebook::react::GtkIconsConstants getConstants(
      facebook::jsi::Runtime& /*rt*/) {
    return {.normalIconSize = normalIconSize_};
  }

  // Registers the icon's GResource, in base64, once for each icon: an app
  // that reloads asks again. On JavaScript's thread, so that the icon is there
  // for what mounts next.
  void registerIcon(
      facebook::jsi::Runtime& rt,
      const std::string& name,
      const std::string& resource);
  void addIconToTheme(
      facebook::jsi::Runtime& rt,
      const std::string& name,
      const std::string& resource);

 private:
  const double normalIconSize_;
};

} // namespace rngtk
