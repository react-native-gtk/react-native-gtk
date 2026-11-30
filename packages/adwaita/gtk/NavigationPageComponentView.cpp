#include "NavigationPageComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

NavigationPageComponentView::NavigationPageComponentView(RngtkView* view)
    : ComponentView(view),
      page_(ADW_NAVIGATION_PAGE(
          g_object_ref_sink(g_object_new(ADW_TYPE_NAVIGATION_PAGE, nullptr)))) {
}

NavigationPageComponentView::~NavigationPageComponentView() {
  g_clear_object(&page_);
}

void NavigationPageComponentView::sendPopped() const {
  if (const auto* emitter = eventEmitterAs<AdwNavigationPageEventEmitter>()) {
    emitter->onPopped({});
  }
}

void NavigationPageComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwNavigationPageProps&>(*props);
  adw_navigation_page_set_title(page_, newProps.title.c_str());
  adw_navigation_page_set_can_pop(page_, newProps.canPop);
}

void NavigationPageComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::adwaita
