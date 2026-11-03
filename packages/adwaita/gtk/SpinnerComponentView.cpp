#include "SpinnerComponentView.h"

#include <adwaita.h>

namespace rngtk::adwaita {

using namespace facebook::react;

Size SpinnerComponentView::naturalSize() {
  GtkWidget* spinner = g_object_ref_sink(adw_spinner_new());
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      spinner,
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      nullptr,
      &width,
      nullptr,
      nullptr);
  gtk_widget_measure(
      spinner,
      GTK_ORIENTATION_VERTICAL,
      width,
      nullptr,
      &height,
      nullptr,
      nullptr);
  g_object_unref(spinner);
  return {
      .width = static_cast<Float>(width), .height = static_cast<Float>(height)};
}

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
