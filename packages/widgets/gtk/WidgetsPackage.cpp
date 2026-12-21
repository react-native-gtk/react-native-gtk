#include <rngtk-widgets/WidgetsPackage.h>

#include "ActionRowComponentView.h"
#include "AvatarComponentView.h"
#include "BannerComponentView.h"
#include "ButtonComponentView.h"
#include "CardComponentView.h"
#include "ComboRowComponentView.h"
#include "ContextMenuComponentView.h"
#include "DialogComponentView.h"
#include "DropDownComponentView.h"
#include "FontsModule.h"
#include "HeaderBarComponentView.h"
#include "IconsModule.h"
#include "ListBoxComponentView.h"
#include "ListBoxRowComponentView.h"
#include "MenuButtonComponentView.h"
#include "NavigationPageComponentView.h"
#include "NavigationSplitViewComponentView.h"
#include "NavigationViewComponentView.h"
#include "PopoverComponentView.h"
#include "PreferencesGroupComponentView.h"
#include "PreferencesPageComponentView.h"
#include "ProgressBarComponentView.h"
#include "SearchBarComponentView.h"
#include "StatusPageComponentView.h"
#include "SvgComponentView.h"
#include "SwitchRowComponentView.h"
#include "ToastOverlayComponentView.h"
#include "ToggleButtonComponentView.h"
#include "ToggleGroupComponentView.h"
#include "ToolbarViewComponentView.h"
#include "ToolbarViewShadowNode.h"
#include "ViewStackComponentView.h"
#include "ViewStackPageComponentView.h"
#include "ViewSwitcherBarComponentView.h"
#include "ViewSwitcherComponentView.h"
#include "ViewSwitcherSidebarComponentView.h"

#include <adwaita.h>
#include <react/renderer/components/RNGtkWidgetsSpec/ComponentDescriptors.h>
#include <rngtk/Entry.h>

namespace rngtk::widgets {

using namespace facebook::react;

namespace {

// GTK's entries, which Entry, SearchEntry and PasswordEntry show.
constexpr char EntryComponentName[] = "GtkEntry";
constexpr char SearchEntryComponentName[] = "GtkSearchEntry";
constexpr char PasswordEntryComponentName[] = "GtkPasswordEntry";
// The entry a SearchBar shows, which the bar holds.
constexpr char SearchBarEntryComponentName[] = "GtkSearchBarEntry";

// libadwaita's entry rows, which EntryRow and PasswordEntryRow show: rows of
// a BoxedList, whose title takes the TextInput's placeholder's place.
constexpr char EntryRowComponentName[] = "AdwEntryRow";
constexpr char PasswordEntryRowComponentName[] = "AdwPasswordEntryRow";

GtkWidget* createPasswordEntry() {
  GtkWidget* entry = gtk_password_entry_new();
  gtk_password_entry_set_show_peek_icon(GTK_PASSWORD_ENTRY(entry), TRUE);
  return entry;
}

// As wide as the bar's clamp lets it be.
GtkWidget* createSearchBarEntry() {
  GtkWidget* entry = gtk_search_entry_new();
  gtk_widget_set_hexpand(entry, TRUE);
  return entry;
}

void setEntryRowTitle(GtkWidget* row, const char* title) {
  adw_preferences_row_set_title(ADW_PREFERENCES_ROW(row), title);
}

class WidgetsPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/widgets";
  }

  void registerComponents(ComponentRegistry& registry) override {
    // GTK's own widgets.
    // What a Button measures as until GTK has measured its own.
    ButtonShadowNode::setDefaultSize(naturalSizeOutOfWindow(gtk_button_new()));
    registry.add<ButtonComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ButtonComponentView>(view);
    });
    registry.add<GtkContextMenuComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ContextMenuComponentView>(view);
    });
    // What a DropDown measures as until GTK has measured its own.
    DropDownShadowNode::setDefaultSize(
        naturalSizeOutOfWindow(gtk_drop_down_new(nullptr, nullptr)));
    registry.add<DropDownComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<DropDownComponentView>(view);
    });
    addEntry<EntryComponentName>(registry, {.create = gtk_entry_new});
    addEntry<SearchEntryComponentName>(
        registry, {.create = gtk_search_entry_new});
    addEntry<PasswordEntryComponentName>(
        registry, {.create = createPasswordEntry, .hidesText = true});
    registry.add<SearchBarComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<SearchBarComponentView>(view);
    });
    addEntry<SearchBarEntryComponentName>(
        registry, {.create = createSearchBarEntry, .heldByContainer = true});
    registry.add<ListBoxComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ListBoxComponentView>(view);
    });
    registry.add<ListBoxRowComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ListBoxRowComponentView>(view, /*spacer=*/false);
    });
    registry.add<ListBoxSpacerComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ListBoxRowComponentView>(view, /*spacer=*/true);
    });
    // What a MenuButton measures as until GTK has measured its own.
    MenuButtonShadowNode::setDefaultSize(
        naturalSizeOutOfWindow(gtk_menu_button_new()));
    registry.add<MenuButtonComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<MenuButtonComponentView>(view);
    });
    registry.add<GtkPopoverComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<PopoverComponentView>(view);
    });
    // What a ProgressBar measures as until GTK has measured its own.
    ProgressBarShadowNode::setDefaultSize(
        naturalSizeOutOfWindow(gtk_progress_bar_new()));
    registry.add<ProgressBarComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ProgressBarComponentView>(view);
    });
    registry.add<GtkSvgComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<SvgComponentView>(view);
    });
    // What a ToggleButton measures as until GTK has measured its own.
    ToggleButtonShadowNode::setDefaultSize(
        naturalSizeOutOfWindow(gtk_toggle_button_new()));
    registry.add<ToggleButtonComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToggleButtonComponentView>(view);
    });

    // libadwaita's.
    registry.add<HeaderBarComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<HeaderBarComponentView>(view);
    });
    // What an Avatar measures as until GTK has measured its own.
    AvatarShadowNode::setDefaultSize(naturalSizeOutOfWindow(
        adw_avatar_new(AdwAvatarProps{}.size, nullptr, FALSE)));
    registry.add<AvatarComponentDescriptor>(
        [imageManager = std::make_shared<const ImageManager>(
             registry.contextContainer())](RngtkView* view) {
          return std::make_shared<AvatarComponentView>(view, imageManager);
        });
    registry.add<BannerComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<BannerComponentView>(view);
    });
    registry.add<AdwCardComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<CardComponentView>(view);
    });
    registry.add<AdwDialogComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<DialogComponentView>(view);
    });
    registry.add<ActionRowComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ActionRowComponentView>(view);
    });
    registry.add<SwitchRowComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<SwitchRowComponentView>(view);
    });
    registry.add<ComboRowComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ComboRowComponentView>(view);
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
    registry.add<PreferencesGroupComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<PreferencesGroupComponentView>(view);
    });
    registry.add<AdwPreferencesPageComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<PreferencesPageComponentView>(view);
    });
    registry.add<AdwStatusPageComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<StatusPageComponentView>(view);
    });
    registry.add<AdwToastOverlayComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToastOverlayComponentView>(view);
    });
    // What a ToggleGroup measures as until GTK has measured its own.
    ToggleGroupShadowNode::setDefaultSize(
        naturalSizeOutOfWindow(adw_toggle_group_new()));
    registry.add<ToggleGroupComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToggleGroupComponentView>(view);
    });
    registry.add<ToolbarViewComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<ToolbarViewComponentView>(view);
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
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == FontsModule::kModuleName) {
      return std::make_shared<FontsModule>(context.jsInvoker(), fonts_);
    }
    if (name == IconsModule::kModuleName) {
      return std::make_shared<IconsModule>(context.jsInvoker());
    }
    return nullptr;
  }

  void applicationCreated(GtkApplication* application) override {
    // Once the host's AdwApplication has initialized libadwaita, before the
    // React instance starts, which asks for the module.
    g_signal_connect(
        application,
        "startup",
        G_CALLBACK(+[](GApplication* /*application*/, gpointer package) {
          static_cast<WidgetsPackage*>(package)->fonts_ = readFonts();
        }),
        this);
  }

 private:
  Fonts fonts_;
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<WidgetsPackage>();
}

} // namespace rngtk::widgets
