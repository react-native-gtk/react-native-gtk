#include "components/TitleBarComponentView.h"

#include <react/renderer/components/RNGtkSpec/Props.h>

namespace rngtk {

using namespace facebook::react;

TitleBarComponentView::TitleBarComponentView(RngtkView* view)
    : ComponentView(view), request_(GTK_WIDGET(view_), /*hidden=*/false) {}

void TitleBarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  request_.setHidden(static_cast<const GtkTitleBarProps&>(*props).hidden);
}

} // namespace rngtk
