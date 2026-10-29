#include "components/ActivityIndicatorComponentView.h"

#include "mounting/ViewPropsConversions.h"
#include "mounting/WidgetStyle.h"

#include <react/renderer/components/FBReactNativeSpec/Props.h>

namespace rngtk {

using namespace facebook::react;

ActivityIndicatorComponentView::ActivityIndicatorComponentView(RngtkView* view)
    : ComponentView(view), spinner_(gtk_spinner_new()) {
  setViewNativeChild(view_, spinner_);
}

ActivityIndicatorComponentView::~ActivityIndicatorComponentView() {
  setViewNativeChild(view_, nullptr);
}

GtkAccessible* ActivityIndicatorComponentView::accessibilityElement() const {
  return GTK_ACCESSIBLE(spinner_);
}

void ActivityIndicatorComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const ActivityIndicatorViewProps&>(*props);
  gtk_spinner_set_spinning(GTK_SPINNER(spinner_), newProps.animating);
  gtk_widget_set_visible(
      spinner_, newProps.animating || !newProps.hidesWhenStopped);
  // Without a color, the theme's text color, as Android uses its theme's.
  setWidgetStyle(
      spinner_,
      newProps.color ? std::string(kWidgetStyleSelector) + " { color: " +
              cssColor(toGdkRGBA(newProps.color, GdkRGBA{})) + "; }"
                     : "");
}

} // namespace rngtk
