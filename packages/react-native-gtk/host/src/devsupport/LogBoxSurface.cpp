#include "devsupport/LogBoxSurface.h"

#include "MainThread.h"

#include <glog/logging.h>

namespace rngtk {

LogBoxSurface::LogBoxSurface(
    std::function<void()> showSurface,
    std::function<void()> hideSurface)
    : showSurface_(std::move(showSurface)),
      hideSurface_(std::move(hideSurface)) {}

// The surface starts when LogBox shows, as Android's starts when its dialog
// does: a reload then restarts it only if LogBox was showing, before the new
// instance's JavaScript can show it again.
void LogBoxSurface::createContentView(std::string appKey) {
  if (appKey != "LogBox") {
    LOG(ERROR) << "LogBoxSurface only runs the LogBox app, not " << appKey;
    return;
  }
  ready_ = true;
}

bool LogBoxSurface::isContentViewReady() {
  return ready_;
}

void LogBoxSurface::destroyContentView() {
  ready_ = false;
  hide();
}

void LogBoxSurface::show() {
  if (!ready_ || showing_.exchange(true)) {
    return;
  }
  updateOnMain(true);
}

void LogBoxSurface::hide() {
  if (!showing_.exchange(false)) {
    return;
  }
  updateOnMain(false);
}

bool LogBoxSurface::isShowing() {
  return showing_;
}

// In the order JavaScript asked, as the main thread runs tasks in order.
void LogBoxSurface::updateOnMain(bool show) {
  runOnMainThread([weakThis = weak_from_this(), show] {
    if (auto strongThis = weakThis.lock()) {
      (show ? strongThis->showSurface_ : strongThis->hideSurface_)();
    }
  });
}

} // namespace rngtk
