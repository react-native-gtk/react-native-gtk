#include <rngtk/SizedByGtk.h>

#include "mounting/ViewWidget.h"

namespace rngtk {

SizedByGtk::SizedByGtk(RngtkView* view, Sizes sizes) : view_(view) {
  setViewSizedByGtk(
      view_,
      [this](const SizedByGtkState& size) {
        size_ = size;
        report();
      },
      sizes == Sizes::Width);
}

SizedByGtk::~SizedByGtk() {
  setViewSizedByGtk(view_, nullptr);
}

void SizedByGtk::updateState(const facebook::react::State::Shared& state) {
  state_ = std::static_pointer_cast<
      const facebook::react::ConcreteState<SizedByGtkState>>(state);
  report();
}

void SizedByGtk::report() {
  if (!state_ || state_->getData() == size_ ||
      (!size_.allocated && !size_.natural)) {
    return;
  }
  // At once, on the main thread, as iOS's scroll view reports its content
  // offset: GTK's widgets wait for it as the surface settles, so what it lays
  // out shows in the same frame.
  state_->updateState(
      SizedByGtkState{size_},
      facebook::react::EventQueue::UpdateMode::unstable_Immediate);
}

} // namespace rngtk
