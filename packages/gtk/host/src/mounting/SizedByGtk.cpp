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

void SizedByGtk::updateState(const facebook::react::State::Shared& state) {
  // SizedByGtkComponentDescriptor makes its states.
  state_ = std::static_pointer_cast<const SizedByGtkConcreteState>(state);
  report();
}

void SizedByGtk::report() {
  if (!state_ || state_->getData() == size_ ||
      (!size_.allocated && !size_.natural)) {
    return;
  }
  auto family = state_->family();
  if (!family) {
    return;
  }
  // As the surface settles, with what its other views report, in one commit:
  // GTK's widgets wait for it, so what it lays out shows in the same frame.
  reportSizedByGtk(view_, {.family = std::move(family), .size = size_});
}

} // namespace rngtk
