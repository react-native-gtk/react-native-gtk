#include <react-native-adwaita/AdwaitaPackage.h>

#include <adwaita.h>

namespace rngtk {

namespace {

// libadwaita's style manager sets GTK's gtk-interface-color-scheme from its
// own color scheme, so the app sets the style manager's, never GTK's
// setting.
AdwColorScheme adwaitaColorScheme(GtkInterfaceColorScheme colorScheme) {
  switch (colorScheme) {
    case GTK_INTERFACE_COLOR_SCHEME_LIGHT:
      return ADW_COLOR_SCHEME_FORCE_LIGHT;
    case GTK_INTERFACE_COLOR_SCHEME_DARK:
      return ADW_COLOR_SCHEME_FORCE_DARK;
    default:
      return ADW_COLOR_SCHEME_DEFAULT;
  }
}

class AdwaitaPackage : public Package {
 public:
  std::string name() const override {
    return "@melix99/react-native-adwaita";
  }

  void configureApplication(ApplicationConfig& config) override {
    config.applicationType = ADW_TYPE_APPLICATION;
    config.setColorScheme = [](GtkInterfaceColorScheme colorScheme) {
      adw_style_manager_set_color_scheme(
          adw_style_manager_get_default(), adwaitaColorScheme(colorScheme));
    };
  }
};

} // namespace

std::unique_ptr<Package> createAdwaitaPackage() {
  return std::make_unique<AdwaitaPackage>();
}

} // namespace rngtk
