#include "ToolbarViewContentComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

ToolbarViewContentComponentView::ToolbarViewContentComponentView(
    RngtkView* view)
    : ComponentView(view) {}

void ToolbarViewContentComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::adwaita
