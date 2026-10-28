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
  state_ = std::static_pointer_cast<
      const facebook::react::ConcreteState<SizedByGtkState>>(state);
  report();
}

void SizedByGtk::report() {
  if (!state_ || state_->getData() == size_ ||
      (!size_.allocated && !size_.natural)) {
    return;
  }
  // An allocated size at once, on the main thread, as iOS's scroll view
  // reports its content offset: GTK reports it as it allocates the view,
  // which then places its children at the frames of that size, in the same
  // frame. A natural size as React Native's components report theirs, which
  // lays the view out again after the frame, as the view's parent has placed
  // its other children already.
  state_->updateState(
      SizedByGtkState{size_},
      size_.allocated
          ? facebook::react::EventQueue::UpdateMode::unstable_Immediate
          : facebook::react::EventQueue::UpdateMode::Asynchronous);
}

} // namespace rngtk
