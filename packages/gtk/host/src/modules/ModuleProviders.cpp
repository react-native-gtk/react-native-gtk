#include "modules/ModuleProviders.h"

#include "modules/AccessibilityManagerModule.h"
#include "modules/AlertModule.h"
#include "modules/AppStateModule.h"
#include "modules/AppearanceModule.h"
#include "modules/BlobModule.h"
#include "modules/DeviceInfoModule.h"
#include "modules/FileReaderModule.h"
#include "modules/ImageLoaderModule.h"
#include "modules/LinkingModule.h"
#include "modules/NetworkingModule.h"
#include "modules/PlatformConstantsModule.h"
#include "modules/WebSocketModule.h"

#include <react/nativemodule/intersectionobserver/NativeIntersectionObserver.h>
#include <react/nativemodule/mutationobserver/NativeMutationObserver.h>
#include <react/nativemodule/resizeobserver/NativeResizeObserver.h>

namespace rngtk {

using namespace facebook::react;

TurboModuleProvider createModuleProvider(
    std::shared_ptr<WindowState> windowState,
    std::weak_ptr<ImageLoader> imageLoader,
    std::shared_ptr<BlobStore> blobs,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme,
    std::weak_ptr<GtkMountingManager> mountingManager) {
  // The instance's WebSocket module, once JavaScript asks for it, which
  // BlobModule sends Blobs on.
  auto webSocketModule = std::make_shared<std::weak_ptr<WebSocketModule>>();
  return [windowState = std::move(windowState),
          imageLoader = std::move(imageLoader),
          blobs = std::move(blobs),
          setColorScheme = std::move(setColorScheme),
          mountingManager = std::move(mountingManager),
          webSocketModule](
             const std::string& name,
             const std::shared_ptr<CallInvoker>& jsInvoker)
             -> std::shared_ptr<TurboModule> {
    if (name == PlatformConstantsModule::kModuleName) {
      return std::make_shared<PlatformConstantsModule>(jsInvoker);
    }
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
    if (name == AccessibilityManagerModule::kModuleName) {
      auto module = std::make_shared<AccessibilityManagerModule>(
          jsInvoker, windowState, mountingManager);
      windowState->addObserver(module);
      return module;
    }
    if (name == AlertModule::kModuleName) {
      return std::make_shared<AlertModule>(jsInvoker);
    }
    if (name == LinkingModule::kModuleName) {
      return std::make_shared<LinkingModule>(jsInvoker);
    }
    if (name == ImageLoaderModule::kModuleName) {
      return std::make_shared<ImageLoaderModule>(jsInvoker, imageLoader);
    }
    if (name == NetworkingModule::kModuleName) {
      return std::make_shared<NetworkingModule>(jsInvoker, blobs);
    }
    if (name == WebSocketModule::kModuleName) {
      auto module = std::make_shared<WebSocketModule>(jsInvoker, blobs);
      *webSocketModule = module;
      return module;
    }
    if (name == BlobModule::kModuleName) {
      return std::make_shared<BlobModule>(jsInvoker, blobs, [webSocketModule] {
        return webSocketModule->lock();
      });
    }
    if (name == FileReaderModule::kModuleName) {
      return std::make_shared<FileReaderModule>(jsInvoker, blobs);
    }
    // React Native's own, which its defaults only provide behind feature
    // flags.
    if (name == NativeIntersectionObserver::kModuleName) {
      return std::make_shared<NativeIntersectionObserver>(jsInvoker);
    }
    if (name == NativeMutationObserver::kModuleName) {
      return std::make_shared<NativeMutationObserver>(jsInvoker);
    }
    if (name == NativeResizeObserver::kModuleName) {
      return std::make_shared<NativeResizeObserver>(jsInvoker);
    }
    return nullptr;
  };
}

} // namespace rngtk
