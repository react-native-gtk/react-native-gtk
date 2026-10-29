#include "ViewStackPageComponentView.h"

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

ViewStackPageComponentView::ViewStackPageComponentView(RngtkView* view)
    : ComponentView(view) {}

void ViewStackPageComponentView::setPage(AdwViewStackPage* page) {
  page_ = page;
  if (page_ != nullptr && props_) {
    updatePage(propsAs<AdwViewStackPageProps>());
  }
}

void ViewStackPageComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  if (page_ != nullptr) {
    updatePage(static_cast<const AdwViewStackPageProps&>(*props));
  }
}

void ViewStackPageComponentView::updatePage(
    const AdwViewStackPageProps& props) {
  adw_view_stack_page_set_name(page_, props.name.c_str());
  adw_view_stack_page_set_title(page_, props.title.c_str());
  adw_view_stack_page_set_icon_name(
      page_, props.iconName.empty() ? nullptr : props.iconName.c_str());
  adw_view_stack_page_set_badge_number(
      page_, static_cast<guint>(std::max(0, props.badgeNumber)));
  adw_view_stack_page_set_needs_attention(page_, props.needsAttention);
  adw_view_stack_page_set_starts_section(page_, props.startsSection);
  adw_view_stack_page_set_section_title(
      page_, props.sectionTitle.empty() ? nullptr : props.sectionTitle.c_str());
}

void ViewStackPageComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::adwaita
