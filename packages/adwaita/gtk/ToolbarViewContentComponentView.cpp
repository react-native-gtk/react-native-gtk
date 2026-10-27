#include "ToolbarViewContentComponentView.h"

namespace rngtk {

ToolbarViewContentComponentView::ToolbarViewContentComponentView(
    RngtkView* view)
    : ComponentView(view) {
  setViewSizedByGtk(view_, [this](int width, int height) {
    size_ = Size{
        .width = static_cast<Float>(width),
        .height = static_cast<Float>(height)};
    updateSize();
  });
}

ToolbarViewContentComponentView::~ToolbarViewContentComponentView() {
  setViewSizedByGtk(view_, nullptr);
}

void ToolbarViewContentComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  state_ = std::static_pointer_cast<
      const ToolbarViewContentShadowNode::ConcreteState>(state);
  updateSize();
}

void ToolbarViewContentComponentView::updateSize() {
  if (state_ && size_.width > 0 && size_.height > 0 &&
      state_->getData().size != size_) {
    // At once, on the main thread, as iOS's scroll view reports its content
    // offset: GTK reports a size as it allocates the view, which then places
    // its children at the frames of that size, in the same frame.
    state_->updateState(
        ToolbarViewContentState{.size = size_},
        EventQueue::UpdateMode::unstable_Immediate);
  }
}

} // namespace rngtk
