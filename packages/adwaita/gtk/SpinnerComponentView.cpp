#include "SpinnerComponentView.h"

#include <adwaita.h>

namespace rngtk::adwaita {

using namespace facebook::react;

SpinnerComponentView::SpinnerComponentView(RngtkView* view)
    : ComponentView(view), spinner_(adw_spinner_new()) {
  setViewNativeChild(view_, spinner_);
}

SpinnerComponentView::~SpinnerComponentView() {
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* SpinnerComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(spinner_);
}

void SpinnerComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::adwaita
