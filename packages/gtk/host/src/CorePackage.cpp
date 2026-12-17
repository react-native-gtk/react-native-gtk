#include "CorePackage.h"

#include "app/DesktopSettings.h"
#include "app/MemoryWarnings.h"
#include "app/Windows.h"
#include "blob/BlobModule.h"
#include "blob/BlobStore.h"
#include "blob/FileReaderModule.h"
#include "components/ActivityIndicatorComponentView.h"
#include "components/ButtonComponentView.h"
#include "components/ContextMenuComponentView.h"
#include "components/DropDownComponentView.h"
#include "components/ImageComponentView.h"
#include "components/ListBoxComponentView.h"
#include "components/ListBoxRowComponentView.h"
#include "components/MenuButtonComponentView.h"
#include "components/ModalHostViewComponentView.h"
#include "components/ParagraphComponentView.h"
#include "components/ParagraphView.h"
#include "components/PopoverComponentView.h"
#include "components/ScrollViewComponentView.h"
#include "components/ScrollViewShadowNode.h"
#include "components/ShortcutsComponentView.h"
#include "components/SlotComponentView.h"
#include "components/SvgComponentView.h"
#include "components/SwitchComponentView.h"
#include "components/SwitchShadowNode.h"
#include "components/TextInputComponentView.h"
#include "images/ImageLoader.h"
#include "images/ImageLoaderModule.h"
#include "modules/AccessibilityManagerModule.h"
#include "modules/AlertModule.h"
#include "modules/AppStateModule.h"
#include "modules/AppearanceModule.h"
#include "modules/DeviceInfoModule.h"
#include "modules/GtkIconsModule.h"
#include "modules/GtkWindowModule.h"
#include "modules/I18nManagerModule.h"
#include "modules/LinkingModule.h"
#include "modules/PlatformConstantsModule.h"
#include "modules/StatusBarManagerModule.h"
#include "modules/VibrationModule.h"
#include "mounting/GtkMountingManager.h"
#include "network/NetworkingModule.h"
#include "network/WebSocketModule.h"

#include <React/View.h>
#include <react/nativemodule/intersectionobserver/NativeIntersectionObserver.h>
#include <react/nativemodule/mutationobserver/NativeMutationObserver.h>
#include <react/nativemodule/resizeobserver/NativeResizeObserver.h>
#include <react/renderer/animated/AnimatedModule.h>
#include <react/renderer/animated/NativeAnimatedNodesManagerProvider.h>
#include <react/renderer/components/FBReactNativeSpec/ComponentDescriptors.h>
#include <react/renderer/components/RNGtkSpec/ComponentDescriptors.h>
#include <react/renderer/components/image/ImageComponentDescriptor.h>
#include <react/renderer/components/iostextinput/TextInputComponentDescriptor.h>
#include <react/renderer/components/modal/ModalHostViewComponentDescriptor.h>
#include <react/renderer/components/text/ParagraphComponentDescriptor.h>
#include <react/renderer/components/text/RawTextComponentDescriptor.h>
#include <react/renderer/components/text/SelectableParagraphComponentDescriptor.h>
#include <react/renderer/components/text/TextComponentDescriptor.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <rngtk/Entry.h>
#include <rngtk/ThemeColors.h>

#include <string_view>
#include <unordered_map>

namespace rngtk {

using namespace facebook::react;

namespace {

// What the host's context container holds under `key`, as a T.
template <typename T>
T fromContext(const ReactContext& context, const char* key) {
  return context.contextContainer()->at<T>(key);
}

std::shared_ptr<const Windows> windows(const ReactContext& context) {
  return fromContext<std::shared_ptr<const Windows>>(
      context, Windows::kContextContainerKey);
}

std::shared_ptr<const DesktopSettings> desktopSettings(
    const ReactContext& context) {
  return fromContext<std::shared_ptr<const DesktopSettings>>(
      context, DesktopSettings::kContextContainerKey);
}

std::shared_ptr<BlobStore> blobStore(const ReactContext& context) {
  return fromContext<std::shared_ptr<BlobStore>>(
      context, BlobStore::kContextContainerKey);
}

// A module that reports the windows' states, which hears of their changes.
template <typename Module, typename... Args>
std::shared_ptr<TurboModule> createWindowsModule(
    const ReactContext& context,
    Args&&... args) {
  auto appWindows = windows(context);
  auto module = std::make_shared<Module>(
      context.jsInvoker(), appWindows, std::forward<Args>(args)...);
  appWindows->addObserver(module);
  return module;
}

// A module that reports the desktop's settings, which hears of their changes.
template <typename Module, typename... Args>
std::shared_ptr<TurboModule> createDesktopSettingsModule(
    const ReactContext& context,
    Args&&... args) {
  auto settings = desktopSettings(context);
  auto module = std::make_shared<Module>(
      context.jsInvoker(), settings, std::forward<Args>(args)...);
  settings->addObserver(module);
  return module;
}

using CreateModule = std::shared_ptr<TurboModule> (*)(const ReactContext&);

// The host's native modules, by name, as iOS's RCTCoreModulesClassProvider
// lists its core modules: the modules that report the platform, the window,
// the app state, the color scheme, accessibility and the locale, Alert's and
// Linking's, those that do nothing on a desktop (StatusBar's and
// Vibration's), the image loader, networking, WebSocket, Blob and FileReader
// modules, C++ Animated, and React Native's observers, which its defaults only
// provide behind feature flags.
const std::unordered_map<std::string_view, CreateModule>& coreModules() {
  static const std::unordered_map<std::string_view, CreateModule> modules{
      {PlatformConstantsModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<PlatformConstantsModule>(context.jsInvoker());
       }},
      {DeviceInfoModule::kModuleName,
       [](const ReactContext& context) {
         // The active window's size and scale, with the desktop's font
         // scale.
         auto settings = desktopSettings(context);
         auto appWindows = windows(context);
         auto module = std::make_shared<DeviceInfoModule>(
             context.jsInvoker(), appWindows, settings);
         appWindows->addObserver(module);
         settings->addObserver(module);
         return std::shared_ptr<TurboModule>(module);
       }},
      {AppStateModule::kModuleName,
       [](const ReactContext& context) {
         // The windows' activity, and the system's memory warnings.
         auto appWindows = windows(context);
         auto module =
             std::make_shared<AppStateModule>(context.jsInvoker(), appWindows);
         appWindows->addObserver(module);
         fromContext<std::shared_ptr<const MemoryWarnings>>(
             context, MemoryWarnings::kContextContainerKey)
             ->addObserver(module);
         return std::shared_ptr<TurboModule>(module);
       }},
      {AppearanceModule::kModuleName,
       [](const ReactContext& context) {
         return createDesktopSettingsModule<AppearanceModule>(
             context,
             fromContext<std::function<void(GtkInterfaceColorScheme)>>(
                 context, AppearanceModule::kSetColorSchemeKey));
       }},
      {GtkWindowModule::kModuleName,
       [](const ReactContext& context) {
         return createWindowsModule<GtkWindowModule>(
             context,
             fromContext<GtkWindowModule::OpenWindow>(
                 context, GtkWindowModule::kOpenWindowKey),
             fromContext<std::function<void()>>(
                 context, GtkWindowModule::kQuitKey));
       }},
      {AccessibilityManagerModule::kModuleName,
       [](const ReactContext& context) {
         return createDesktopSettingsModule<AccessibilityManagerModule>(
             context,
             fromContext<std::weak_ptr<GtkMountingManager>>(
                 context, GtkMountingManager::kContextContainerKey));
       }},
      {I18nManagerModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<I18nManagerModule>(
             context.jsInvoker(),
             fromContext<std::shared_ptr<I18nUtil>>(
                 context, I18nUtil::kContextContainerKey),
             fromContext<I18nUtil::Layout>(
                 context, I18nUtil::Layout::kContextContainerKey));
       }},
      {AlertModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<AlertModule>(
             context.jsInvoker(),
             fromContext<ShowAlert>(context, AlertModule::kShowAlertKey));
       }},
      {LinkingModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<LinkingModule>(
             context.jsInvoker(),
             fromContext<std::shared_ptr<OpenedUrls>>(
                 context, OpenedUrls::kContextContainerKey));
       }},
      {GtkIconsModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<GtkIconsModule>(
             context.jsInvoker(), currentTheme().normalIconSize());
       }},
      {StatusBarManagerModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<StatusBarManagerModule>(context.jsInvoker());
       }},
      {VibrationModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<VibrationModule>(context.jsInvoker());
       }},
      {ImageLoaderModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<ImageLoaderModule>(
             context.jsInvoker(),
             fromContext<std::shared_ptr<ImageLoader>>(
                 context, ImageLoader::kContextContainerKey));
       }},
      {NetworkingModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<NetworkingModule>(
             context.jsInvoker(), blobStore(context));
       }},
      {WebSocketModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<WebSocketModule>(
             context.jsInvoker(), blobStore(context));
       }},
      // It sends Blobs on the instance's WebSockets.
      {BlobModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<BlobModule>(
             context.jsInvoker(),
             blobStore(context),
             [weakContext = context.weak_from_this()]()
                 -> std::shared_ptr<WebSocketModule> {
               auto context = weakContext.lock();
               return context
                   ? std::static_pointer_cast<WebSocketModule>(
                         context->getTurboModule(
                             std::string(WebSocketModule::kModuleName)))
                   : nullptr;
             });
       }},
      {FileReaderModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<FileReaderModule>(
             context.jsInvoker(), blobStore(context));
       }},
      {AnimatedModule::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         // Animated's native driver, on the scheduler's animation backend,
         // with new animated nodes for each React instance.
         return std::make_shared<AnimatedModule>(
             context.jsInvoker(),
             std::make_shared<NativeAnimatedNodesManagerProvider>());
       }},
      {NativeIntersectionObserver::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<NativeIntersectionObserver>(
             context.jsInvoker());
       }},
      {NativeMutationObserver::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<NativeMutationObserver>(context.jsInvoker());
       }},
      {NativeResizeObserver::kModuleName,
       [](const ReactContext& context) -> std::shared_ptr<TurboModule> {
         return std::make_shared<NativeResizeObserver>(context.jsInvoker());
       }},
  };
  return modules;
}

// GTK's entries, which Entry, SearchEntry and PasswordEntry show
// (`@react-native-gtk/gtk/entry`).
constexpr char EntryComponentName[] = "GtkEntry";
constexpr char SearchEntryComponentName[] = "GtkSearchEntry";
constexpr char PasswordEntryComponentName[] = "GtkPasswordEntry";

GtkWidget* createPasswordEntry() {
  GtkWidget* entry = gtk_password_entry_new();
  gtk_password_entry_set_show_peek_icon(GTK_PASSWORD_ENTRY(entry), TRUE);
  return entry;
}

// React Native's core components and the host's native modules, as
// Android's MainReactPackage and CoreModulesPackage provide them, through the
// API every package uses: they take what they need from the host's context
// container.
class CorePackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/gtk";
  }

  void registerComponents(ComponentRegistry& registry) override;

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    const auto& modules = coreModules();
    auto createModule = modules.find(name);
    return createModule != modules.end() ? createModule->second(context)
                                         : nullptr;
  }
};

void CorePackage::registerComponents(ComponentRegistry& registry) {
  const auto& contextContainer = registry.contextContainer();
  auto textLayoutManager =
      std::make_shared<const TextLayoutManager>(contextContainer);
  auto windows = contextContainer->at<std::shared_ptr<const Windows>>(
      Windows::kContextContainerKey);
  auto desktopSettings =
      contextContainer->at<std::shared_ptr<const DesktopSettings>>(
          DesktopSettings::kContextContainerKey);
  registry.add<ActivityIndicatorViewComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ActivityIndicatorComponentView>(view);
  });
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
  registry.add<ImageComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ImageComponentView>(view);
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
  registry.add<ModalHostViewComponentDescriptor>([windows](RngtkView* view) {
    auto componentView =
        std::make_shared<ModalHostViewComponentView>(view, windows);
    // It lays its content out at its window's size.
    windows->addObserver(componentView);
    return componentView;
  });
  auto createParagraphView = [desktopSettings](RngtkView* view) {
    auto componentView =
        std::make_shared<ParagraphComponentView>(view, desktopSettings);
    // It lays its text out with the desktop's fonts.
    desktopSettings->addObserver(componentView);
    return componentView;
  };
  registry.add<ParagraphComponentDescriptor>(
      createParagraphView, RNGTK_TYPE_PARAGRAPH_VIEW);
  // Selectable text, which is a paragraph too, as on Android and iOS.
  registry.add<SelectableParagraphComponentDescriptor>(
      createParagraphView, RNGTK_TYPE_PARAGRAPH_VIEW);
  registry.add<RawTextComponentDescriptor>();
  registry.add<ScrollViewComponentDescriptor>(
      [desktopSettings](RngtkView* view) {
        auto componentView =
            std::make_shared<ScrollViewComponentView>(view, desktopSettings);
        // It keeps the room its scrollbars take as the desktop's.
        desktopSettings->addObserver(componentView);
        return componentView;
      });
  registry.add<ListBoxComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ListBoxComponentView>(view);
  });
  registry.add<ListBoxRowComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ListBoxRowComponentView>(view, /*spacer=*/false);
  });
  registry.add<ListBoxSpacerComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ListBoxRowComponentView>(view, /*spacer=*/true);
  });
  registry.add<GtkShortcutsComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<ShortcutsComponentView>(view);
  });
  registry.add<SlotComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<SlotComponentView>(view);
  });
  // What a Switch measures as until GTK has measured its own.
  SwitchShadowNode::setDefaultSize(naturalSizeOutOfWindow(gtk_switch_new()));
  registry.add<GtkSvgComponentDescriptor>(
      [](RngtkView* view) { return std::make_shared<SvgComponentView>(view); });
  registry.add<SwitchComponentDescriptor>([](RngtkView* view) {
    return std::make_shared<SwitchComponentView>(view);
  });
  registry.add<TextComponentDescriptor>();
  registry.add<TextInputComponentDescriptor>(
      [textLayoutManager, desktopSettings](RngtkView* view) {
        auto componentView = std::make_shared<TextInputComponentView>(
            view, textLayoutManager, desktopSettings);
        // It styles its text with the desktop's fonts.
        desktopSettings->addObserver(componentView);
        return componentView;
      });
  addEntry<EntryComponentName>(registry, {.create = gtk_entry_new});
  addEntry<SearchEntryComponentName>(
      registry, {.create = gtk_search_entry_new});
  addEntry<PasswordEntryComponentName>(
      registry, {.create = createPasswordEntry, .hidesText = true});
  registry.add<ViewComponentDescriptor>();
}

} // namespace

std::unique_ptr<Package> createCorePackage() {
  return std::make_unique<CorePackage>();
}

} // namespace rngtk
