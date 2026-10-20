#include "modules/ModuleProviders.h"

#include "modules/AlertModule.h"
#include "modules/AppStateModule.h"
#include "modules/AppearanceModule.h"
#include "modules/DeviceInfoModule.h"
#include "modules/LinkingModule.h"
#include "modules/PlatformConstantsModule.h"

#include <react/http/IHttpClient.h>
#include <react/http/IWebSocketClient.h>
#include <react/io/ImageLoaderModule.h>
#include <react/io/NetworkingModule.h>
#include <react/io/WebSocketModule.h>
#include <react/nativemodule/intersectionobserver/NativeIntersectionObserver.h>
#include <react/nativemodule/mutationobserver/NativeMutationObserver.h>
#include <react/nativemodule/resizeobserver/NativeResizeObserver.h>

namespace rngtk {

using namespace facebook::react;

TurboModuleProvider createModuleProvider(
    std::shared_ptr<WindowState> windowState,
    std::weak_ptr<IImageLoader> imageLoader,
    std::function<void(GtkInterfaceColorScheme)> setColorScheme) {
  return [windowState = std::move(windowState),
          imageLoader = std::move(imageLoader),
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
    // ReactCxxPlatform's, with the host's loader for Image.getSize, prefetch
    // and queryCache.
    if (name == ImageLoaderModule::kModuleName) {
      return std::make_shared<ImageLoaderModule>(jsInvoker, imageLoader);
    }
    // ReactCxxPlatform's, with the host's libsoup clients, for fetch,
    // XMLHttpRequest and WebSocket.
    if (name == NetworkingModule::kModuleName) {
      return std::make_shared<NetworkingModule>(
          jsInvoker, getHttpClientFactory());
    }
    if (name == WebSocketModule::kModuleName) {
      return std::make_shared<WebSocketModule>(
          jsInvoker, getWebSocketClientFactory());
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
