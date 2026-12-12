#include "CardComponentView.h"

#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>

namespace rngtk::adwaita {

using namespace facebook::react;

CardComponentView::CardComponentView(RngtkView* view) : ComponentView(view) {
  gtk_widget_add_css_class(GTK_WIDGET(view_), "card");
}

void CardComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  auto* widget = GTK_WIDGET(view_);
  if (static_cast<const AdwCardProps&>(*props).activatable) {
    gtk_widget_add_css_class(widget, "activatable");
  } else {
    gtk_widget_remove_css_class(widget, "activatable");
  }
}

} // namespace rngtk::adwaita
