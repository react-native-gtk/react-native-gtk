#include "modules/ModuleProviders.h"

#include "modules/AlertModule.h"
#include "modules/AppStateModule.h"
#include "modules/AppearanceModule.h"
#include "modules/DeviceInfoModule.h"
#include "modules/LinkingModule.h"
#include "modules/PlatformConstantsModule.h"

#include <react/devsupport/SourceCodeModule.h>
#include <react/io/ImageLoaderModule.h>

namespace rngtk {

using namespace facebook::react;

TurboModuleProvider createModuleProvider(
    std::shared_ptr<WindowState> windowState,
    std::weak_ptr<IImageLoader> imageLoader,
    std::string bundleUri,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme) {
  return [windowState = std::move(windowState),
          imageLoader = std::move(imageLoader),
          bundleUri = std::move(bundleUri),
          setColorScheme = std::move(setColorScheme)](
             const std::string& name,
             const std::shared_ptr<CallInvoker>& jsInvoker)
             -> std::shared_ptr<TurboModule> {
    if (name == PlatformConstantsModule::kModuleName) {
      return std::make_shared<PlatformConstantsModule>(jsInvoker);
    }
    // In place of ReactCxxPlatform's, which report a fixed window and no app
    // state.
    if (name == DeviceInfoModule::kModuleName) {
      auto module = std::make_shared<DeviceInfoModule>(jsInvoker, windowState);
      windowState->addObserver(module);
      return module;
    }
    if (name == AppStateModule::kModuleName) {
      auto module = std::make_shared<AppStateModule>(jsInvoker, windowState);
      windowState->addObserver(module);
      return module;
    }
    if (name == AppearanceModule::kModuleName) {
      auto module = std::make_shared<AppearanceModule>(
          jsInvoker, windowState, setColorScheme);
      windowState->addObserver(module);
      return module;
    }
    // Modules ReactCxxPlatform has none of.
    if (name == AlertModule::kModuleName) {
      return std::make_shared<AlertModule>(jsInvoker);
    }
    if (name == LinkingModule::kModuleName) {
      return std::make_shared<LinkingModule>(jsInvoker);
    }
    // React Native finds bundled assets next to the script this reports.
    // ReactCxxPlatform reports none for a bundle file, unlike iOS and Android.
    if (name == SourceCodeModule::kModuleName && !bundleUri.empty()) {
      return std::make_shared<SourceCodeModule>(jsInvoker, bundleUri);
    }
    // ReactCxxPlatform's, with the host's loader for Image.getSize, prefetch
    // and queryCache.
    if (name == ImageLoaderModule::kModuleName) {
      return std::make_shared<ImageLoaderModule>(jsInvoker, imageLoader);
    }
    return nullptr;
  };
}

} // namespace rngtk
