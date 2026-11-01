#include "components/SvgComponentView.h"

#include "mounting/ViewPropsConversions.h"

#include <glog/logging.h>
#include <react/renderer/core/propsConversions.h>
#include <rngtk/View.h>
#include <rngtk/WidgetStyle.h>

namespace rngtk {

using namespace facebook::react;

const char SvgComponentName[] = "GtkSvg";

SvgProps::SvgProps(
    const PropsParserContext& context,
    const SvgProps& sourceProps,
    const RawProps& rawProps)
    : ViewProps(context, sourceProps, rawProps),
      source(convertRawProp(
          context,
          rawProps,
          "source",
          sourceProps.source,
          std::string{})),
      icon(convertRawProp(
          context,
          rawProps,
          "icon",
          sourceProps.icon,
          std::string{})),
      svgState(convertRawProp(
          context,
          rawProps,
          "svgState",
          sourceProps.svgState,
          0)),
      color(convertRawProp(
          context,
          rawProps,
          "color",
          sourceProps.color,
          SharedColor{})) {}

SvgComponentView::SvgComponentView(RngtkView* view)
    : ComponentView(view), svg_(gtk_svg_widget_new()) {
  // It only shows: what's interactive is the view around it, as React Native's
  // touches, focus and accessibility are the view's.
  gtk_widget_set_can_target(GTK_WIDGET(svg_), FALSE);
  gtk_widget_set_focusable(GTK_WIDGET(svg_), FALSE);
  gtk_accessible_update_state(
      GTK_ACCESSIBLE(svg_), GTK_ACCESSIBLE_STATE_HIDDEN, TRUE, -1);
  setViewNativeChild(view_, GTK_WIDGET(svg_));
}

SvgComponentView::~SvgComponentView() {
  setViewNativeChild(view_, nullptr);
}

void SvgComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const SvgProps&>(*props);
  if (newProps.icon != icon_ || newProps.source != source_) {
    icon_ = newProps.icon;
    source_ = newProps.source;
    GBytes* bytes = nullptr;
    if (icon_.empty()) {
      bytes = g_bytes_new(source_.data(), source_.size());
    } else {
      const std::string path = std::string(kIconsResourcePath) +
          "/scalable/actions/" + icon_ + ".svg";
      GError* error = nullptr;
      bytes = g_resources_lookup_data(
          path.c_str(), G_RESOURCE_LOOKUP_FLAGS_NONE, &error);
      if (bytes == nullptr) {
        LOG(ERROR) << "No icon named " << icon_ << ": " << error->message;
        g_error_free(error);
      }
    }
    if (bytes != nullptr) {
      gtk_svg_widget_load_from_bytes(svg_, bytes);
      g_bytes_unref(bytes);
    }
  }
  gtk_svg_widget_set_state(svg_, static_cast<unsigned int>(newProps.svgState));
  setWidgetStyle(
      GTK_WIDGET(svg_),
      newProps.color ? std::string(kWidgetStyleSelector) + " { color: " +
              cssColor(toGdkRGBA(newProps.color, GdkRGBA{})) + "; }"
                     : "");
}

} // namespace rngtk
