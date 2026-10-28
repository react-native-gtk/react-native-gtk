#include <rngtk/SizedByGtk.h>

#include "mounting/ViewWidget.h"

namespace rngtk {

SizedByGtk::SizedByGtk(RngtkView* view) : view_(view) {
  setViewSizedByGtk(view_, [this](int width, int height) {
    size_ = facebook::react::Size{
        .width = static_cast<facebook::react::Float>(width),
        .height = static_cast<facebook::react::Float>(height)};
    reportSize();
  });
}

SizedByGtk::~SizedByGtk() {
  setViewSizedByGtk(view_, nullptr);
}

void SizedByGtk::updateState(const facebook::react::State::Shared& state) {
  state_ = std::static_pointer_cast<
      const facebook::react::ConcreteState<SizedByGtkState>>(state);
  reportSize();
}

void SizedByGtk::reportSize() {
  if (state_ && size_.width > 0 && size_.height > 0 &&
      state_->getData().size != size_) {
    // At once, on the main thread, as iOS's scroll view reports its content
    // offset: GTK reports a size as it allocates the view, which then places
    // its children at the frames of that size, in the same frame.
    state_->updateState(
        SizedByGtkState{.size = size_},
        facebook::react::EventQueue::UpdateMode::unstable_Immediate);
  }
}

} // namespace rngtk
