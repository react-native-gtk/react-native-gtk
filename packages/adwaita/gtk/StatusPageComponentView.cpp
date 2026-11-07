#include "StatusPageComponentView.h"

#include <glog/logging.h>
#include <react/renderer/components/RNGtkAdwaitaSpec/Props.h>
#include <rngtk/Slot.h>

namespace rngtk::adwaita {

using namespace facebook::react;

StatusPageComponentView::StatusPageComponentView(RngtkView* view)
    : ComponentView(view),
      statusPage_(ADW_STATUS_PAGE(adw_status_page_new())),
      // As large as what it holds, which the status page centers below its
      // text.
      child_(
          {.horizontal = GTK_ALIGN_CENTER, .vertical = GTK_ALIGN_CENTER},
          [this](GtkWidget* child) {
            adw_status_page_set_child(statusPage_, child);
          }) {
  setViewNativeChild(view_, GTK_WIDGET(statusPage_));
}

StatusPageComponentView::~StatusPageComponentView() {
  child_.set(nullptr);
  setViewNativeChild(view_, nullptr);
}

void StatusPageComponentView::mountChild(RngtkView* child, int /*index*/) {
  if (slotName(child) != "child" || child_.get() != nullptr) {
    LOG(WARNING) << "A StatusPage's child must be its one slot";
    return;
  }
  child_.set(child);
}

void StatusPageComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child == child_.get()) {
    child_.set(nullptr);
  }
}

void StatusPageComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwStatusPageProps&>(*props);
  adw_status_page_set_icon_name(
      statusPage_,
      newProps.iconName.empty() ? nullptr : newProps.iconName.c_str());
  adw_status_page_set_title(statusPage_, newProps.title.c_str());
  // The status page reads its description as Pango markup.
  char* description = g_markup_escape_text(newProps.description.c_str(), -1);
  adw_status_page_set_description(
      statusPage_, newProps.description.empty() ? nullptr : description);
  g_free(description);
}

} // namespace rngtk::adwaita
