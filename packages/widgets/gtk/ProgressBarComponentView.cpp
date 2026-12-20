#include "ProgressBarComponentView.h"

#include <algorithm>
#include <cmath>

namespace rngtk::widgets {

using namespace facebook::react;

ProgressBarComponentView::ProgressBarComponentView(RngtkView* view)
    : ComponentView(view),
      progressBar_(GTK_PROGRESS_BAR(gtk_progress_bar_new())) {
  setViewNativeChild(view_, GTK_WIDGET(progressBar_));
}

ProgressBarComponentView::~ProgressBarComponentView() {
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* ProgressBarComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(progressBar_);
}

void ProgressBarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const GtkProgressBarProps&>(*props);
  // Clamped here, as GTK clamps what it draws, but not the value it gives
  // assistive technologies.
  gtk_progress_bar_set_fraction(
      progressBar_,
      std::isfinite(newProps.progress) ? std::clamp(newProps.progress, 0.0, 1.0)
                                       : 0.0);
  gtk_progress_bar_set_show_text(progressBar_, !newProps.text.empty());
  gtk_progress_bar_set_text(
      progressBar_, newProps.text.empty() ? nullptr : newProps.text.c_str());
}

void ProgressBarComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::widgets
