#include "components/ActivityIndicatorComponentView.h"

#include "mounting/ViewPropsConversions.h"
#include "mounting/WidgetStyle.h"

#include <react/renderer/components/FBReactNativeSpec/Props.h>

namespace rngtk {

ActivityIndicatorComponentView::ActivityIndicatorComponentView(RngtkView* view)
    : ComponentView(view), spinner_(gtk_spinner_new()) {
  setViewNativeChild(view_, spinner_);
}

ActivityIndicatorComponentView::~ActivityIndicatorComponentView() {
  setViewNativeChild(view_, nullptr);
}

void ActivityIndicatorComponentView::update(const ShadowView& shadowView) {
  const auto props =
      std::dynamic_pointer_cast<const ActivityIndicatorViewProps>(
          shadowView.props);
  if (!props) {
    return;
  }
  gtk_spinner_set_spinning(GTK_SPINNER(spinner_), props->animating);
  gtk_widget_set_visible(
      spinner_, props->animating || !props->hidesWhenStopped);
  // Without a color, the theme's text color, as Android uses its theme's.
  setWidgetStyle(
      spinner_,
      props->color ? std::string(kWidgetStyleSelector) + " { color: " +
              cssColor(toGdkRGBA(props->color, GdkRGBA{})) + "; }"
                   : "");
}

} // namespace rngtk
