#include "app/Packages.h"

#include "components/GtkTheme.h"
#include "modules/AppearanceModule.h"
#include "modules/GtkAlert.h"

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
  std::string createWindowOwner;
  std::string showAlertOwner;
  std::string themeOwner;
  for (const auto& package : packages) {
    ApplicationConfig config;
    package->configureApplication(config);
    const bool setsApplicationType =
        config.applicationType != GTK_TYPE_APPLICATION;
    const bool setsColorScheme = static_cast<bool>(config.setColorScheme);
    const bool createsWindow = static_cast<bool>(config.createWindow);
    const bool showsAlerts = static_cast<bool>(config.showAlert);
    const bool setsTheme = static_cast<bool>(config.theme);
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
            "the color scheme") ||
        !takeHook(
            combined.createWindow,
            std::move(config.createWindow),
            createsWindow,
            createWindowOwner,
            *package,
            "the window") ||
        !takeHook(
            combined.showAlert,
            std::move(config.showAlert),
            showsAlerts,
            showAlertOwner,
            *package,
            "the alerts") ||
        !takeHook(
            combined.theme,
            std::move(config.theme),
            setsTheme,
            themeOwner,
            *package,
            "the theme")) {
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
  if (!combined.createWindow) {
    combined.createWindow = [](GtkApplication* application,
                               GtkWidget* content) {
      GtkWidget* window = gtk_application_window_new(application);
      gtk_window_set_child(GTK_WINDOW(window), content);
      return GTK_WINDOW(window);
    };
  }
  if (!combined.showAlert) {
    combined.showAlert = showGtkAlert;
  }
  if (!combined.theme) {
    combined.theme = createGtkTheme();
  }
  return combined;
}

} // namespace rngtk
