#include "HeaderBarComponentView.h"

#include <adwaita.h>
#include <glog/logging.h>
#include <rngtk/Slot.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

// As large as what it holds: GTK would stretch it to the header bar's height.
constexpr HeldAlignment kSideAlignment{
    .horizontal = GTK_ALIGN_START,
    .vertical = GTK_ALIGN_CENTER};

} // namespace

HeaderBarComponentView::HeaderBarComponentView(RngtkView* view)
    : ComponentView(view),
      headerBar_(adw_header_bar_new()),
      windowTitle_(GTK_WIDGET(g_object_ref_sink(adw_window_title_new("", "")))),
      start_(
          HeldViews::Adds::Last,
          kSideAlignment,
          [this](GtkWidget* slot) {
            adw_header_bar_pack_start(ADW_HEADER_BAR(headerBar_), slot);
          },
          [this](GtkWidget* slot) { remove(slot); }),
      end_(
          HeldViews::Adds::First,
          kSideAlignment,
          [this](GtkWidget* slot) {
            adw_header_bar_pack_end(ADW_HEADER_BAR(headerBar_), slot);
          },
          [this](GtkWidget* slot) { remove(slot); }),
      // As large as what it holds: GTK would stretch it across the header bar.
      title_(
          {.horizontal = GTK_ALIGN_CENTER, .vertical = GTK_ALIGN_CENTER},
          [this](GtkWidget* /*slot*/) { updateTitleWidget(); }) {
  setViewNativeChild(view_, headerBar_);
}

HeaderBarComponentView::~HeaderBarComponentView() {
  start_.set({});
  end_.set({});
  title_.set(nullptr);
  adw_header_bar_set_title_widget(ADW_HEADER_BAR(headerBar_), nullptr);
  setViewNativeChild(view_, nullptr);
  g_clear_object(&windowTitle_);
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
    title_.set(child);
    return;
  }
  pack();
}

void HeaderBarComponentView::unmountChild(RngtkView* child, int /*index*/) {
  std::erase(children_, child);
  if (child == title_.get()) {
    title_.set(nullptr);
    return;
  }
  pack();
}

void HeaderBarComponentView::pack() {
  start_.set(slotsNamed(children_, "start"));
  end_.set(slotsNamed(children_, "end"));
}

void HeaderBarComponentView::remove(GtkWidget* slot) {
  adw_header_bar_remove(ADW_HEADER_BAR(headerBar_), slot);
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
  GtkWidget* titleWidget = title_.get() != nullptr ? GTK_WIDGET(title_.get())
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
