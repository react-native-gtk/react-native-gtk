#pragma once

#include <RNGtkWidgetsSpec/RNGtkWidgetsSpecJSI.h>

#include <memory>
#include <string>

namespace rngtk::widgets {

// Icons given as compiled GResources, from memory, so that Svg shows them by
// name, and what takes only an icon's name, such as libadwaita's view
// switchers, finds them in the icon theme. `src/NativeGtkIcons` is its spec,
// which React Native's specs have no counterpart for.
class GtkIconsModule
    : public facebook::react::NativeGtkIconsCxxSpec<GtkIconsModule> {
 public:
  explicit GtkIconsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeGtkIconsCxxSpec(std::move(jsInvoker)) {}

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
};

} // namespace rngtk::widgets
