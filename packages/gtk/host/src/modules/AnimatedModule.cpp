#include "modules/AnimatedModule.h"

#include "app/FrameCallback.h"

#include <react/renderer/animated/AnimatedModule.h>
#include <react/renderer/animated/NativeAnimatedNodesManagerProvider.h>

#include <functional>
#include <memory>

namespace rngtk {

using namespace facebook::react;

std::shared_ptr<TurboModule> createAnimatedModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<const Windows> windows) {
  auto frameCallback = FrameCallback::create(std::move(windows));
  auto nodesManagerProvider =
      std::make_shared<NativeAnimatedNodesManagerProvider>(
          [frameCallback](std::function<void()>&& onRender, bool /*isAsync*/) {
            frameCallback->start(std::move(onRender));
          },
          [frameCallback](bool /*isAsync*/) { frameCallback->stop(); });
  return std::make_shared<AnimatedModule>(
      std::move(jsInvoker), std::move(nodesManagerProvider));
}

} // namespace rngtk
