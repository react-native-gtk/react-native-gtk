#include "app/FrameCallback.h"

#include "app/AppWindow.h"
#include "runtime/MainThread.h"

namespace rngtk {

std::shared_ptr<FrameCallback> FrameCallback::create(
    std::shared_ptr<const Windows> windows) {
  auto frameCallback = std::make_shared<FrameCallback>(windows);
  windows->addObserver(frameCallback);
  return frameCallback;
}

void FrameCallback::start(OnFrame&& onFrame) {
  {
    std::scoped_lock lock(mutex_);
    onFrame_ = std::move(onFrame);
  }
  updateTickCallback();
}

void FrameCallback::stop() {
  {
    std::scoped_lock lock(mutex_);
    onFrame_ = nullptr;
  }
  updateTickCallback();
}

void FrameCallback::windowsChanged(const Windows& /*windows*/) {
  if (!isInFrame_) {
    update();
  }
}

void FrameCallback::updateTickCallback() {
  runOnMainThread([weakThis = weak_from_this()] {
    auto strongThis = weakThis.lock();
    // During a frame, the tick callback decides once the function returns.
    if (strongThis && !strongThis->isInFrame_) {
      strongThis->update();
    }
  });
}

void FrameCallback::update() {
  bool hasFunction = false;
  {
    std::scoped_lock lock(mutex_);
    hasFunction = onFrame_ != nullptr;
  }
  AppWindow* active = windows_->activeWindow();
  GtkWidget* widget =
      hasFunction && active != nullptr ? GTK_WIDGET(active->window()) : nullptr;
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

gboolean FrameCallback::onTick(
    GtkWidget* /*widget*/,
    GdkFrameClock* frameClock,
    gpointer data) {
  auto self = static_cast<std::weak_ptr<FrameCallback>*>(data)->lock();
  if (!self) {
    return G_SOURCE_REMOVE;
  }
  // A copy, called unlocked, so that starting and stopping never wait for a
  // frame.
  OnFrame onFrame;
  {
    std::scoped_lock lock(self->mutex_);
    onFrame = self->onFrame_;
  }
  if (onFrame) {
    self->isInFrame_ = true;
    onFrame(
        std::chrono::microseconds(gdk_frame_clock_get_frame_time(frameClock)));
    self->isInFrame_ = false;
  }
  bool hasFunction = false;
  {
    std::scoped_lock lock(self->mutex_);
    hasFunction = self->onFrame_ != nullptr;
  }
  if (hasFunction) {
    return G_SOURCE_CONTINUE;
  }
  self->tickId_ = 0;
  self->widget_ = nullptr;
  return G_SOURCE_REMOVE;
}

} // namespace rngtk
