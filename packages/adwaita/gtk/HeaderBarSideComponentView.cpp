#include "HeaderBarSideComponentView.h"

namespace rngtk::adwaita {

using namespace facebook::react;

HeaderBarSideComponentView::HeaderBarSideComponentView(
    RngtkView* view,
    GtkPackType packType)
    : ComponentView(view), packType_(packType) {}

} // namespace rngtk::adwaita
