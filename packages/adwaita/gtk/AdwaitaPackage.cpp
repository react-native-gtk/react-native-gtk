#include <rngtk-adwaita/AdwaitaPackage.h>

#include "AdwaitaFontsModule.h"
#include "AvatarComponentView.h"
#include "BoxedListComponentView.h"
#include "HeaderBarComponentView.h"
#include "HeaderBarSideComponentView.h"
#include "NavigationPageComponentView.h"
#include "NavigationSplitViewComponentView.h"
#include "NavigationViewComponentView.h"
#include "SpinnerComponentView.h"
#include "StatusPageComponentView.h"
#include "StatusPageShadowNode.h"
#include "ToolbarViewComponentView.h"
#include "ToolbarViewContentComponentView.h"
#include "ToolbarViewShadowNode.h"
#include "ViewStackComponentView.h"
#include "ViewStackPageComponentView.h"
#include "ViewSwitcherBarComponentView.h"
#include "ViewSwitcherComponentView.h"
#include "ViewSwitcherSidebarComponentView.h"
#include "ViewSwitcherSidebarSlotComponentView.h"

#include <adwaita.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/ComponentDescriptors.h>
#include <rngtk/Entry.h>
#include <rngtk/ThemeColors.h>

namespace rngtk::adwaita {

using namespace facebook::react;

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

// libadwaita's entry rows, which EntryRow and PasswordEntryRow show: rows of
// a BoxedList, whose title takes the TextInput's
// placeholder's place.
constexpr char EntryRowComponentName[] = "AdwEntryRow";
constexpr char PasswordEntryRowComponentName[] = "AdwPasswordEntryRow";

void setEntryRowTitle(GtkWidget* row, const char* title) {
  adw_preferences_row_set_title(ADW_PREFERENCES_ROW(row), title);
}

class AdwaitaPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/adwaita";
  }

  void registerComponents(ComponentRegistry& registry) override {
    registry.add<HeaderBarComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarComponentView>(view);
    });
    registry.add<AdwHeaderBarStartComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarSideComponentView>(view, GTK_PACK_START);
    });
    registry.add<AdwHeaderBarEndComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarSideComponentView>(view, GTK_PACK_END);
    });
    // What an Avatar measures as until GTK has measured its own.
    AvatarShadowNode::setDefaultSize(AvatarComponentView::naturalSize());
    registry.add<AvatarComponentDescriptor>(
        [imageManager = std::make_shared<const ImageManager>(
             registry.contextContainer())](RngtkView* view) {
          return std::make_shared<AvatarComponentView>(view, imageManager);
        });
    registry.add<BoxedListComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<BoxedListComponentView>(view);
    });
    addEntry<EntryRowComponentName>(
        registry,
        {.create = adw_entry_row_new,
         .setPlaceholder = setEntryRowTitle,
         .isTextBoxItsText = true,
         .heldByContainer = true});
    addEntry<PasswordEntryRowComponentName>(
        registry,
        {.create = adw_password_entry_row_new,
         .setPlaceholder = setEntryRowTitle,
         .hidesText = true,
         .isTextBoxItsText = true,
         .heldByContainer = true});
    registry.add<AdwNavigationViewComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<NavigationViewComponentView>(view);
    });
    registry.add<NavigationPageComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<NavigationPageComponentView>(view);
    });
    registry.add<AdwNavigationSplitViewComponentDescriptor>(
        [](RngtkView* view) {
          return std::make_shared<NavigationSplitViewComponentView>(view);
        });
    // What a Spinner measures as until GTK has measured its own.
    SpinnerShadowNode::setDefaultSize(SpinnerComponentView::naturalSize());
    registry.add<SpinnerComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<SpinnerComponentView>(view);
    });
    registry.add<StatusPageComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<StatusPageComponentView>(view);
    });
    registry.add<ToolbarViewComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToolbarViewComponentView>(view);
    });
    registry.add<ToolbarViewContentComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToolbarViewContentComponentView>(view);
    });
    registry.add<AdwViewStackComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ViewStackComponentView>(view);
    });
    registry.add<ViewStackPageComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ViewStackPageComponentView>(view);
    });
    registry.add<ViewSwitcherComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ViewSwitcherComponentView>(view);
    });
    registry.add<ViewSwitcherBarComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ViewSwitcherBarComponentView>(view);
    });
    registry.add<AdwViewSwitcherSidebarComponentDescriptor>(
        [](RngtkView* view) {
          return std::make_shared<ViewSwitcherSidebarComponentView>(view);
        });
    registry.add<ViewSwitcherSidebarSlotComponentDescriptor>(
        [](RngtkView* view) {
          return std::make_shared<ViewSwitcherSidebarSlotComponentView>(view);
        });
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == AdwaitaFontsModule::kModuleName) {
      return std::make_shared<AdwaitaFontsModule>(context.jsInvoker(), fonts_);
    }
    return nullptr;
  }

  void applicationCreated(GtkApplication* application) override {
    // Once AdwApplication has initialized libadwaita.
    g_signal_connect(
        application,
        "startup",
        G_CALLBACK(+[](GApplication* /*application*/, gpointer package) {
          // Before the React instance starts, which asks for its module.
          static_cast<AdwaitaPackage*>(package)->fonts_ = readFonts();
          // Its style manager changes the stylesheet, its accent color
          // included.
          for (const char* signal :
               {"notify::dark",
                "notify::accent-color",
                "notify::high-contrast"}) {
            g_signal_connect(
                adw_style_manager_get_default(),
                signal,
                G_CALLBACK(+[](GObject*, GParamSpec*, gpointer) {
                  refreshThemeColors();
                }),
                nullptr);
          }
        }),
        this);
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

 private:
  AdwaitaFonts fonts_;
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<AdwaitaPackage>();
}

} // namespace rngtk::adwaita
