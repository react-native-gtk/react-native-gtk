#include "modules/AnimatedModuleProvider.h"

#include "MainThread.h"

#include <react/renderer/animated/AnimatedModule.h>
#include <react/renderer/animated/NativeAnimatedNodesManagerProvider.h>

#include <functional>
#include <memory>
#include <mutex>

namespace rngtk {

using namespace facebook::react;

namespace {

// Calls a function on each frame of a widget's frame clock, from start to
// stop, as Android's Choreographer calls animations back. Start and stop on
// any thread; the function runs on the main thread.
class FrameCallback : public std::enable_shared_from_this<FrameCallback> {
 public:
  explicit FrameCallback(GtkWidget* widget) : widget_(widget) {}

  void start(std::function<void()>&& onFrame) {
    {
      std::scoped_lock lock(mutex_);
      onFrame_ = std::move(onFrame);
    }
    updateTickCallback();
  }

  void stop() {
    {
      std::scoped_lock lock(mutex_);
      onFrame_ = nullptr;
    }
    updateTickCallback();
  }

 private:
  // Adds the widget's tick callback while there is a function to call, and
  // removes it otherwise.
  void updateTickCallback() {
    runOnMainThread([weakThis = weak_from_this()] {
      auto strongThis = weakThis.lock();
      // During a frame, the tick callback decides once the function returns.
      if (!strongThis || strongThis->isInFrame_) {
        return;
      }
      bool hasFunction = false;
      {
        std::scoped_lock lock(strongThis->mutex_);
        hasFunction = strongThis->onFrame_ != nullptr;
      }
      if (hasFunction && strongThis->tickId_ == 0) {
        strongThis->tickId_ = gtk_widget_add_tick_callback(
            strongThis->widget_,
            onTick,
            new std::weak_ptr<FrameCallback>(weakThis),
            [](gpointer data) {
              delete static_cast<std::weak_ptr<FrameCallback>*>(data);
            });
      } else if (!hasFunction && strongThis->tickId_ != 0) {
        gtk_widget_remove_tick_callback(
            strongThis->widget_, strongThis->tickId_);
        strongThis->tickId_ = 0;
      }
    });
  }

  static gboolean
  onTick(GtkWidget* /*widget*/, GdkFrameClock* /*frameClock*/, gpointer data) {
    auto self = static_cast<std::weak_ptr<FrameCallback>*>(data)->lock();
    if (!self) {
      return G_SOURCE_REMOVE;
    }
    // Held while the function runs, so that stopping from another thread, as
    // the animated nodes do when React Native destroys them, waits for the
    // frame to end. The function may stop on this thread.
    std::scoped_lock lock(self->mutex_);
    if (auto onFrame = self->onFrame_) {
      self->isInFrame_ = true;
      onFrame();
      self->isInFrame_ = false;
    }
    if (self->onFrame_) {
      return G_SOURCE_CONTINUE;
    }
    self->tickId_ = 0;
    return G_SOURCE_REMOVE;
  }

  GtkWidget* const widget_;
  std::recursive_mutex mutex_;
  std::function<void()> onFrame_;
  // Main thread only.
  guint tickId_{0};
  bool isInFrame_{false};
};

} // namespace

TurboModuleProvider createAnimatedModuleProvider(GtkWidget* widget) {
  return [widget](
             const std::string& name,
             const std::shared_ptr<CallInvoker>& jsInvoker)
             -> std::shared_ptr<TurboModule> {
    if (name != AnimatedModule::kModuleName) {
      return nullptr;
    }
    auto frameCallback = std::make_shared<FrameCallback>(widget);
    auto nodesManagerProvider =
        std::make_shared<NativeAnimatedNodesManagerProvider>(
            [frameCallback](
                std::function<void()>&& onRender, bool /*isAsync*/) {
              frameCallback->start(std::move(onRender));
            },
            [frameCallback](bool /*isAsync*/) { frameCallback->stop(); });
    return std::make_shared<AnimatedModule>(
        jsInvoker, std::move(nodesManagerProvider));
  };
}

} // namespace rngtk
