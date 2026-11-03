#include "HeaderBarComponentView.h"

#include <adwaita.h>
#include <glog/logging.h>
#include <rngtk/Slot.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

HeaderBarComponentView::HeaderBarComponentView(RngtkView* view)
    : ComponentView(view),
      headerBar_(adw_header_bar_new()),
      windowTitle_(
          GTK_WIDGET(g_object_ref_sink(adw_window_title_new("", "")))) {
  setViewNativeChild(view_, headerBar_);
}

HeaderBarComponentView::~HeaderBarComponentView() {
  for (RngtkView* child : children_) {
    unpack(child);
  }
  adw_header_bar_set_title_widget(ADW_HEADER_BAR(headerBar_), nullptr);
  setViewNativeChild(view_, nullptr);
  g_object_unref(windowTitle_);
}

void HeaderBarComponentView::mountChild(RngtkView* child, int /*index*/) {
  const auto slot = slotName(child);
  if (!slot || (*slot != "start" && *slot != "end" && *slot != "title")) {
    LOG(WARNING) << "A HeaderBar's children must be its slots";
    return;
  }
  // As large as what it holds: GTK would stretch it to the header bar's
  // height, and the title across it.
  gtk_widget_set_halign(
      GTK_WIDGET(child), *slot == "title" ? GTK_ALIGN_CENTER : GTK_ALIGN_START);
  gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_CENTER);
  if (*slot == "title") {
    titleWidget_ = child;
    updateTitleWidget();
    return;
  }
  if (*slot == "start") {
    adw_header_bar_pack_start(ADW_HEADER_BAR(headerBar_), GTK_WIDGET(child));
  } else {
    adw_header_bar_pack_end(ADW_HEADER_BAR(headerBar_), GTK_WIDGET(child));
  }
  children_.push_back(child);
}

void HeaderBarComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child == titleWidget_) {
    titleWidget_ = nullptr;
    updateTitleWidget();
    resetAlignment(child);
    return;
  }
  if (std::ranges::find(children_, child) == children_.end()) {
    return;
  }
  std::erase(children_, child);
  unpack(child);
}

void HeaderBarComponentView::unpack(RngtkView* child) {
  adw_header_bar_remove(ADW_HEADER_BAR(headerBar_), GTK_WIDGET(child));
  resetAlignment(child);
}

void HeaderBarComponentView::resetAlignment(RngtkView* child) {
  gtk_widget_set_halign(GTK_WIDGET(child), GTK_ALIGN_FILL);
  gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_FILL);
}

void HeaderBarComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const AdwHeaderBarProps&>(*props);
  auto* headerBar = ADW_HEADER_BAR(headerBar_);
  hasTitle_ = !newProps.title.empty() || !newProps.subtitle.empty();
  adw_window_title_set_title(
      ADW_WINDOW_TITLE(windowTitle_), newProps.title.c_str());
  adw_window_title_set_subtitle(
      ADW_WINDOW_TITLE(windowTitle_), newProps.subtitle.c_str());
  updateTitleWidget();
  adw_header_bar_set_show_start_title_buttons(
      headerBar, newProps.showStartTitleButtons);
  adw_header_bar_set_show_end_title_buttons(
      headerBar, newProps.showEndTitleButtons);
}

void HeaderBarComponentView::updateTitleWidget() {
  GtkWidget* titleWidget = titleWidget_ != nullptr ? GTK_WIDGET(titleWidget_)
      : hasTitle_                                  ? windowTitle_
                                                   : nullptr;
  auto* headerBar = ADW_HEADER_BAR(headerBar_);
  // Null shows the window's title.
  if (adw_header_bar_get_title_widget(headerBar) != titleWidget) {
    adw_header_bar_set_title_widget(headerBar, titleWidget);
  }
}

void HeaderBarComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::adwaita
