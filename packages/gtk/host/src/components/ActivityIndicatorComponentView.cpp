#include "components/ActivityIndicatorComponentView.h"

#include <rngtk/WidgetStyle.h>
#include "mounting/ViewPropsConversions.h"

#include <adwaita.h>
#include <react/renderer/components/FBReactNativeSpec/Props.h>

namespace rngtk {

using namespace facebook::react;

ActivityIndicatorComponentView::ActivityIndicatorComponentView(RngtkView* view)
    : ComponentView(view),
      spinner_(GTK_WIDGET(g_object_ref_sink(adw_spinner_new()))),
      stopped_(GTK_WIDGET(g_object_ref_sink(gtk_image_new()))) {
  g_autoptr(AdwSpinnerPaintable) paintable = adw_spinner_paintable_new(nullptr);
  gtk_image_set_from_paintable(GTK_IMAGE(stopped_), GDK_PAINTABLE(paintable));
  // As AdwSpinner describes itself.
  gtk_accessible_update_property(
      GTK_ACCESSIBLE(stopped_), GTK_ACCESSIBLE_PROPERTY_LABEL, nullptr, -1);
  setViewNativeChild(view_, shown_);
}

ActivityIndicatorComponentView::~ActivityIndicatorComponentView() {
  setViewNativeChild(view_, nullptr);
  g_clear_object(&spinner_);
  g_clear_object(&stopped_);
}

GtkAccessible* ActivityIndicatorComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(shown_ == stopped_ ? stopped_ : spinner_);
}

void ActivityIndicatorComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const ActivityIndicatorViewProps&>(*props);
  GtkWidget* shown = newProps.animating ? spinner_
      : newProps.hidesWhenStopped       ? nullptr
                                        : stopped_;
  if (shown != shown_) {
    shown_ = shown;
    setViewNativeChild(view_, shown);
  }
  // Without a color, the theme's text color, as Android uses its theme's.
  const std::string style = newProps.color ? std::string(kWidgetStyleSelector) +
          " { color: " + cssColor(toGdkRGBA(newProps.color, GdkRGBA{})) + "; }"
                                           : "";
  setWidgetStyle(spinner_, style);
  setWidgetStyle(stopped_, style);
}

} // namespace rngtk
