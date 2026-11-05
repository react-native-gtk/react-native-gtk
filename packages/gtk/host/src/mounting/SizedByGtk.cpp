#include <rngtk/SizedByGtk.h>

#include "mounting/ViewWidget.h"

namespace rngtk {

SizedByGtk::SizedByGtk(RngtkView* view) : view_(view) {
  setViewSizedByGtk(view_, [this](const SizedByGtkState& size) {
    size_ = size;
    report();
  });
}

SizedByGtk::~SizedByGtk() {
  setViewSizedByGtk(view_, nullptr);
}

void SizedByGtk::setContainerChild(GtkWidget* widget) {
  setViewSizedByGtkContainerChild(view_, widget);
}

void SizedByGtk::updateState(const facebook::react::State::Shared& state) {
  state_ = std::dynamic_pointer_cast<const SizedByGtkStateAccess>(state);
  report();
}

void SizedByGtk::report() {
  if (!state_ || state_->sizedByGtk() == size_ ||
      (!size_.allocated && !size_.natural)) {
    return;
  }
  auto family = state_->family();
  if (!family) {
    return;
  }
  // As the surface settles, with what its other views report, in one commit:
  // GTK's widgets wait for it, so what it lays out shows in the same frame.
  // Into the family's newest state, as another part of it may have changed.
  reportSizedByGtk(
      view_,
      {.family = std::move(family),
       .update = [size = size_](const facebook::react::State& newest)
           -> facebook::react::StateData::Shared {
         const auto* state =
             dynamic_cast<const SizedByGtkStateAccess*>(&newest);
         return state != nullptr ? state->withSizedByGtk(size) : nullptr;
       }});
}

} // namespace rngtk
