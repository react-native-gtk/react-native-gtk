#include "modules/AnimatedModule.h"

#include "app/AppWindow.h"
#include "runtime/MainThread.h"

#include <react/renderer/animated/AnimatedModule.h>
#include <react/renderer/animated/NativeAnimatedNodesManagerProvider.h>

#include <functional>
#include <memory>
#include <mutex>

namespace rngtk {

using namespace facebook::react;

namespace {

// Calls a function on each frame of the active window's frame clock, from
// start to stop, as Android's Choreographer calls animations back: another
// window's once that one hides, as a hidden window's clock stops. Start and
// stop on any thread; the function runs on the main thread.
class FrameCallback : public std::enable_shared_from_this<FrameCallback>,
                      public Windows::Observer {
 public:
  explicit FrameCallback(std::shared_ptr<const Windows> windows)
      : windows_(std::move(windows)) {}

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

  // The active window may have changed, as one hides before it closes.
  void windowsChanged(const Windows& /*windows*/) override {
    if (!isInFrame_) {
      update();
    }
  }

 private:
  void updateTickCallback() {
    runOnMainThread([weakThis = weak_from_this()] {
      auto strongThis = weakThis.lock();
      // During a frame, the tick callback decides once the function returns.
      if (strongThis && !strongThis->isInFrame_) {
        strongThis->update();
      }
    });
  }

  // Ticks on the active window while there is a function to call, and not
  // otherwise. Main thread.
  void update() {
    bool hasFunction = false;
    {
      std::scoped_lock lock(mutex_);
      hasFunction = onFrame_ != nullptr;
    }
    AppWindow* active = windows_->activeWindow();
    GtkWidget* widget = hasFunction && active != nullptr
        ? GTK_WIDGET(active->window())
        : nullptr;
    if (widget == widget_) {
      return;
    }
    if (tickId_ != 0) {
      gtk_widget_remove_tick_callback(widget_, tickId_);
      tickId_ = 0;
    }
    widget_ = widget;
    if (widget == nullptr) {
      return;
    }
    tickId_ = gtk_widget_add_tick_callback(
        widget,
        onTick,
        new std::weak_ptr<FrameCallback>(weak_from_this()),
        [](gpointer data) {
          delete static_cast<std::weak_ptr<FrameCallback>*>(data);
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
    self->widget_ = nullptr;
    return G_SOURCE_REMOVE;
  }

  const std::shared_ptr<const Windows> windows_;
  std::recursive_mutex mutex_;
  std::function<void()> onFrame_;
  // Main thread only: the window it ticks on, which it leaves as the window
  // hides, before it goes.
  GtkWidget* widget_{nullptr};
  guint tickId_{0};
  bool isInFrame_{false};
};

} // namespace

std::shared_ptr<TurboModule> createAnimatedModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::shared_ptr<const Windows> windows) {
  auto frameCallback = std::make_shared<FrameCallback>(windows);
  windows->addObserver(frameCallback);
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
