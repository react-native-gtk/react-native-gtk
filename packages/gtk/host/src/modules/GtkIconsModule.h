#pragma once

#include <ReactCommon/TurboModule.h>

#include <memory>

namespace rngtk {

// Icons given as compiled GResources, from memory, so that Svg shows them by
// name, and what takes only an icon's name, such as libadwaita's view
// switchers, finds them in the icon theme; and the theme's normal icon size,
// which icons take without one of their own. `packages/gtk/svg` has its spec,
// which React Native's specs have no counterpart for.
class GtkIconsModule : public facebook::react::TurboModule {
 public:
  static constexpr const char* kModuleName = "GtkIcons";

  GtkIconsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      float normalIconSize);

  float normalIconSize() const {
    return normalIconSize_;
  }

 private:
  float normalIconSize_;
};

} // namespace rngtk
