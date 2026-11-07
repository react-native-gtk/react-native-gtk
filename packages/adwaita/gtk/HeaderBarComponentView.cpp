#include "HeaderBarComponentView.h"

#include <adwaita.h>
#include <glog/logging.h>
#include <rngtk/Slot.h>

#include <algorithm>
#include <ranges>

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
  children_.clear();
  pack();
  adw_header_bar_set_title_widget(ADW_HEADER_BAR(headerBar_), nullptr);
  setViewNativeChild(view_, nullptr);
  g_object_unref(windowTitle_);
}

void HeaderBarComponentView::mountChild(RngtkView* child, int index) {
  const auto slot = slotName(child);
  if (!slot || (*slot != "start" && *slot != "end" && *slot != "title")) {
    LOG(WARNING) << "A HeaderBar's children must be its slots";
  }
  // Every child, so the indexes of those after it stay React's.
  children_.insert(
      children_.begin() +
          std::clamp(index, 0, static_cast<int>(children_.size())),
      child);
  if (slot == "title") {
    // As large as what it holds: GTK would stretch it across the header bar.
    gtk_widget_set_halign(GTK_WIDGET(child), GTK_ALIGN_CENTER);
    gtk_widget_set_valign(GTK_WIDGET(child), GTK_ALIGN_CENTER);
    titleWidget_ = child;
    updateTitleWidget();
    return;
  }
  pack();
}

void HeaderBarComponentView::unmountChild(RngtkView* child, int /*index*/) {
  std::erase(children_, child);
  if (child == titleWidget_) {
    titleWidget_ = nullptr;
    updateTitleWidget();
    return;
  }
  pack();
}

void HeaderBarComponentView::pack() {
  std::vector<RngtkView*> start;
  std::vector<RngtkView*> end;
  for (RngtkView* child : children_) {
    const auto slot = slotName(child);
    if (slot == "start") {
      start.push_back(child);
    } else if (slot == "end") {
      end.push_back(child);
    }
  }
  // libadwaita appends what it packs at the start, and puts what it packs at
  // the end before the rest: what stays in place is the start's first slots
  // and the end's last ones.
  const auto keptStart = static_cast<size_t>(
      std::ranges::mismatch(start_, start).in1 - start_.begin());
  const auto keptEnd = static_cast<size_t>(
      std::ranges::mismatch(std::views::reverse(end_), std::views::reverse(end))
          .in1 -
      end_.rbegin());
  if (keptStart == start_.size() && keptStart == start.size() &&
      keptEnd == end_.size() && keptEnd == end.size()) {
    return;
  }
  // The keyboard focus, which the window moves elsewhere once it draws if a
  // slot that holds it moves.
  GtkRoot* root = gtk_widget_get_root(headerBar_);
  GtkWidget* focus = root != nullptr ? gtk_root_get_focus(root) : nullptr;
  if (focus != nullptr) {
    g_object_ref(focus);
  }
  auto* headerBar = ADW_HEADER_BAR(headerBar_);
  for (size_t i = keptStart; i < start_.size(); ++i) {
    adw_header_bar_remove(headerBar, GTK_WIDGET(start_[i]));
  }
  for (size_t i = 0; i < end_.size() - keptEnd; ++i) {
    adw_header_bar_remove(headerBar, GTK_WIDGET(end_[i]));
  }
  // As large as what they hold: GTK would stretch them to the header bar's
  // height.
  for (size_t i = keptStart; i < start.size(); ++i) {
    gtk_widget_set_halign(GTK_WIDGET(start[i]), GTK_ALIGN_START);
    gtk_widget_set_valign(GTK_WIDGET(start[i]), GTK_ALIGN_CENTER);
    adw_header_bar_pack_start(headerBar, GTK_WIDGET(start[i]));
  }
  for (size_t i = end.size() - keptEnd; i-- > 0;) {
    gtk_widget_set_halign(GTK_WIDGET(end[i]), GTK_ALIGN_START);
    gtk_widget_set_valign(GTK_WIDGET(end[i]), GTK_ALIGN_CENTER);
    adw_header_bar_pack_end(headerBar, GTK_WIDGET(end[i]));
  }
  start_ = std::move(start);
  end_ = std::move(end);
  if (focus != nullptr) {
    // Setting it again keeps it where it is, back in the window, and a
    // text's selection, which grabbing the focus would select all of.
    if (gtk_widget_get_root(focus) == root) {
      gtk_root_set_focus(root, focus);
    }
    g_object_unref(focus);
  }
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
