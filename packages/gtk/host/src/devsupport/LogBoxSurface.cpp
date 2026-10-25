#include "devsupport/LogBoxSurface.h"

namespace rngtk {

LogBoxSurface::LogBoxSurface(
    std::function<void()> showSurface,
    std::function<void()> hideSurface)
    : showSurface_(std::move(showSurface)),
      hideSurface_(std::move(hideSurface)) {}

// The surface starts when LogBox shows, as Android's starts when its dialog
// does, and stops when it hides.
void LogBoxSurface::show() {
  if (!showing_ && !closed_) {
    showing_ = true;
    showSurface_();
  }
}

void LogBoxSurface::hide() {
  if (showing_) {
    showing_ = false;
    hideSurface_();
  }
}

void LogBoxSurface::close() {
  hide();
  closed_ = true;
}

} // namespace rngtk
