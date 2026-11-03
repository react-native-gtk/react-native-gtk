#include "BoxedListComponentView.h"

#include <glog/logging.h>

#include <algorithm>

namespace rngtk::adwaita {

using namespace facebook::react;

namespace {

// The widget a child view shows as a row, or null if it is not a row.
GtkWidget* rowOf(RngtkView* child) {
  const ComponentView* componentView = componentViewOf(child);
  GtkWidget* widget =
      componentView != nullptr ? componentView->containerChild() : nullptr;
  return widget != nullptr && GTK_IS_LIST_BOX_ROW(widget) ? widget : nullptr;
}

} // namespace

BoxedListComponentView::BoxedListComponentView(RngtkView* view)
    : ComponentView(view), listBox_(GTK_LIST_BOX(gtk_list_box_new())) {
  // As libadwaita's boxed lists are: rows to activate, not to select.
  gtk_list_box_set_selection_mode(listBox_, GTK_SELECTION_NONE);
  gtk_widget_add_css_class(GTK_WIDGET(listBox_), "boxed-list");
  setViewNativeChild(view_, GTK_WIDGET(listBox_));
}

BoxedListComponentView::~BoxedListComponentView() {
  for (GtkWidget* row : rows_) {
    gtk_list_box_remove(listBox_, row);
  }
  setViewNativeChild(view_, nullptr);
}

void BoxedListComponentView::mountChild(RngtkView* child, int index) {
  GtkWidget* row = rowOf(child);
  if (row == nullptr) {
    LOG(WARNING) << "A BoxedList's children must be rows, such as EntryRow";
    return;
  }
  const auto position =
      rows_.begin() + std::clamp(index, 0, static_cast<int>(rows_.size()));
  // The rows after it stay, with the keyboard focus.
  gtk_list_box_insert(
      listBox_, row, static_cast<int>(position - rows_.begin()));
  rows_.insert(position, row);
}

void BoxedListComponentView::unmountChild(RngtkView* child, int /*index*/) {
  GtkWidget* row = rowOf(child);
  if (row == nullptr || std::ranges::find(rows_, row) == rows_.end()) {
    return;
  }
  std::erase(rows_, row);
  gtk_list_box_remove(listBox_, row);
}

void BoxedListComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

} // namespace rngtk::adwaita
