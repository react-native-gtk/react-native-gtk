#include "Packages.h"

#include "modules/AppearanceModule.h"

#include <iostream>
#include <string>

namespace rngtk {

namespace {

// Takes `hook` from `package` into `combined`, unless an earlier package set
// it. `owner` is the name of the package that set it, empty for none.
template <typename Hook>
bool takeHook(
    Hook& combined,
    Hook&& hook,
    bool isSet,
    std::string& owner,
    const Package& package,
    const char* name) {
  if (!isSet) {
    return true;
  }
  if (!owner.empty()) {
    std::cerr << "Both " << owner << " and " << package.name() << " set "
              << name << ". Link only one of them.\n";
    return false;
  }
  combined = std::forward<Hook>(hook);
  owner = package.name();
  return true;
}

} // namespace

std::optional<ApplicationConfig> configureApplication(
    const std::vector<std::unique_ptr<Package>>& packages) {
  ApplicationConfig combined;
  std::string applicationTypeOwner;
  std::string setColorSchemeOwner;
  for (const auto& package : packages) {
    ApplicationConfig config;
    package->configureApplication(config);
    const bool setsApplicationType =
        config.applicationType != GTK_TYPE_APPLICATION;
    const bool setsColorScheme = static_cast<bool>(config.setColorScheme);
    if (!takeHook(
            combined.applicationType,
            std::move(config.applicationType),
            setsApplicationType,
            applicationTypeOwner,
            *package,
            "the application type") ||
        !takeHook(
            combined.setColorScheme,
            std::move(config.setColorScheme),
            setsColorScheme,
            setColorSchemeOwner,
            *package,
            "the color scheme")) {
      return std::nullopt;
    }
  }
  if (!g_type_is_a(combined.applicationType, GTK_TYPE_APPLICATION)) {
    std::cerr << applicationTypeOwner << "'s application type, "
              << g_type_name(combined.applicationType)
              << ", is no GtkApplication.\n";
    return std::nullopt;
  }
  if (!combined.setColorScheme) {
    combined.setColorScheme = setGtkColorScheme;
  }
  return combined;
}

facebook::react::TurboModuleProvider packageModuleProvider(
    const std::vector<std::unique_ptr<Package>>& packages) {
  return [&packages](
             const std::string& name,
             const std::shared_ptr<facebook::react::CallInvoker>& jsInvoker)
             -> std::shared_ptr<facebook::react::TurboModule> {
    for (const auto& package : packages) {
      if (auto module = package->getTurboModule(name, jsInvoker)) {
        return module;
      }
    }
    return nullptr;
  };
}

} // namespace rngtk
