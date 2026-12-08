#include "components/UnimplementedViewComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/unimplementedview/UnimplementedViewProps.h>
#include <rngtk/View.h>
#include <rngtk/WidgetStyle.h>

#include <string>

namespace rngtk {

using namespace facebook::react;

UnimplementedViewComponentView::UnimplementedViewComponentView(RngtkView* view)
    : ComponentView(view) {
#ifdef RNGTK_DEV
  // As iOS's: white text, wrapped anywhere, centered, on translucent red.
  label_ = gtk_label_new(nullptr);
  // It only shows: touches are the view's, and its children's.
  gtk_widget_set_can_target(label_, FALSE);
  gtk_label_set_wrap(GTK_LABEL(label_), TRUE);
  gtk_label_set_wrap_mode(GTK_LABEL(label_), PANGO_WRAP_CHAR);
  g_autoptr(PangoAttrList) attributes = pango_attr_list_new();
  pango_attr_list_insert(attributes, pango_attr_insert_hyphens_new(FALSE));
  gtk_label_set_attributes(GTK_LABEL(label_), attributes);
  gtk_label_set_justify(GTK_LABEL(label_), GTK_JUSTIFY_CENTER);
  setWidgetStyle(
      label_,
      std::string(kWidgetStyleSelector) +
          " { background-color: rgba(255, 0, 0, 0.3); color: white; }");
  setViewNativeChild(view_, label_);
#endif
}

UnimplementedViewComponentView::~UnimplementedViewComponentView() {
#ifdef RNGTK_DEV
  setViewNativeChild(view_, nullptr);
#endif
}

void UnimplementedViewComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& oldProps) {
  const char* componentName =
      static_cast<const UnimplementedViewProps&>(*props).getComponentName();
  const char* oldComponentName = oldProps
      ? static_cast<const UnimplementedViewProps&>(*oldProps).getComponentName()
      : nullptr;
  if (componentName == oldComponentName || componentName == nullptr) {
    return;
  }
  LOG(ERROR) << "No package registers the native component " << componentName
             << ". Add the package that implements it for GTK, or render "
                "it on other platforms only.";
#ifdef RNGTK_DEV
  gtk_label_set_text(
      GTK_LABEL(label_),
      (std::string("Unimplemented component: <") + componentName + ">")
          .c_str());
#endif
}

} // namespace rngtk
