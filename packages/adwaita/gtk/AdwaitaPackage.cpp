#include <rngtk-adwaita/AdwaitaPackage.h>

#include "HeaderBarComponentView.h"
#include "HeaderBarSideComponentView.h"
#include "ToolbarViewComponentView.h"
#include "ToolbarViewContentComponentView.h"
#include "ToolbarViewShadowNode.h"

#include <adwaita.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/ComponentDescriptors.h>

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

// An AdwHeaderBar's height, as libadwaita's stylesheet makes it.
Float headerBarHeight() {
  GtkWidget* headerBar = GTK_WIDGET(g_object_ref_sink(adw_header_bar_new()));
  int height = 0;
  gtk_widget_measure(
      headerBar,
      GTK_ORIENTATION_VERTICAL,
      -1,
      nullptr,
      &height,
      nullptr,
      nullptr);
  g_object_unref(headerBar);
  return static_cast<Float>(height);
}

class AdwaitaPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/adwaita";
  }

  void registerComponents(ComponentRegistry& registry) override {
    // Called on the main thread, before surfaces start.
    setDefaultHeaderBarHeight(headerBarHeight());
    registry.add<HeaderBarComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarComponentView>(view);
    });
    registry.add<AdwHeaderBarStartComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarSideComponentView>(view, GTK_PACK_START);
    });
    registry.add<AdwHeaderBarEndComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarSideComponentView>(view, GTK_PACK_END);
    });
    registry.add<ToolbarViewComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToolbarViewComponentView>(view);
    });
    registry.add<ToolbarViewContentComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToolbarViewContentComponentView>(view);
    });
  }

  void configureApplication(ApplicationConfig& config) override {
    config.applicationType = ADW_TYPE_APPLICATION;
    // Which has no title bar of its own: the app's HeaderBar is its title
    // bar, as in GNOME's apps.
    config.createWindow = [](GtkApplication* application, GtkWidget* content) {
      GtkWidget* window = adw_application_window_new(application);
      adw_application_window_set_content(
          ADW_APPLICATION_WINDOW(window), content);
      return GTK_WINDOW(window);
    };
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
