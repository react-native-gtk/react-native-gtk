#pragma once

#include <ReactCommon/TurboModule.h>

#include <memory>

namespace rngtk {

// Icons given as compiled GResources, from memory, so that Svg shows them by
// name, and what takes only an icon's name, such as libadwaita's view
// switchers, finds them in the icon theme. `packages/gtk/svg` has its spec,
// which React Native's specs have no counterpart for.
class GtkIconsModule : public facebook::react::TurboModule {
 public:
  static constexpr const char* kModuleName = "GtkIcons";

  explicit GtkIconsModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);
};

} // namespace rngtk
