#include "components/ListBoxComponentView.h"

#include "components/ListBoxRowComponentView.h"

#include <glog/logging.h>
#include <react/renderer/core/propsConversions.h>

#include <algorithm>

namespace rngtk {

using namespace facebook::react;

const char ListBoxComponentName[] = "GtkListBox";

namespace {

GtkSelectionMode selectionModeOf(const std::string& mode) {
  if (mode == "none") {
    return GTK_SELECTION_NONE;
  }
  if (mode == "browse") {
    return GTK_SELECTION_BROWSE;
  }
  return GTK_SELECTION_SINGLE;
}

// The row a child view shows as, or null if it is not a row.
GtkWidget* rowOf(RngtkView* child) {
  GtkWidget* widget = containerChildOf(child);
  return widget != nullptr && GTK_IS_LIST_BOX_ROW(widget) ? widget : nullptr;
}

} // namespace

ListBoxProps::ListBoxProps(
    const PropsParserContext& context,
    const ListBoxProps& sourceProps,
    const RawProps& rawProps)
    : ViewProps(context, sourceProps, rawProps),
      appearance(convertRawProp(
          context,
          rawProps,
          "appearance",
          sourceProps.appearance,
          std::string{})),
      selectionMode(convertRawProp(
          context,
          rawProps,
          "selectionMode",
          sourceProps.selectionMode,
          std::string{"single"})) {}

void ListBoxEventEmitter::onUnselect() const {
  dispatchEvent("unselect");
}

ListBoxComponentView::ListBoxComponentView(RngtkView* view)
    : ComponentView(view),
      listBox_(GTK_LIST_BOX(gtk_list_box_new())),
      adjustment_(GTK_ADJUSTMENT(
          g_object_ref_sink(gtk_adjustment_new(0, 0, 0, 0, 0, 0)))) {
  g_signal_connect(listBox_, "map", G_CALLBACK(onMap), this);
  g_signal_connect(listBox_, "unmap", G_CALLBACK(onUnmap), this);
  g_signal_connect(listBox_, "row-selected", G_CALLBACK(onRowSelected), this);
  g_signal_connect(listBox_, "row-activated", G_CALLBACK(onRowActivated), this);
  setViewNativeChild(view_, GTK_WIDGET(listBox_));
}

ListBoxComponentView::~ListBoxComponentView() {
  disconnectSurface();
  disconnectScrollAdjustment();
  g_object_unref(adjustment_);
  g_signal_handlers_disconnect_by_data(listBox_, this);
  for (const Child& child : children_) {
    gtk_list_box_remove(listBox_, child.row);
  }
  setViewNativeChild(view_, nullptr);
}

void ListBoxComponentView::mountChild(RngtkView* child, int index) {
  GtkWidget* row = rowOf(child);
  if (row == nullptr) {
    LOG(WARNING) << "A ListBox's children must be rows, such as ListBoxRow";
    return;
  }
  const auto position = children_.begin() +
      std::clamp(index, 0, static_cast<int>(children_.size()));
  isApplyingSelection_ = true;
  // The rows after it stay, with the keyboard focus.
  gtk_list_box_insert(
      listBox_, row, static_cast<int>(position - children_.begin()));
  auto* rowView =
      dynamic_cast<ListBoxRowComponentView*>(componentViewOf(child));
  children_.insert(position, {child, row, rowView});
  if (rowView != nullptr) {
    rowView->applySelected();
  }
  isApplyingSelection_ = false;
}

void ListBoxComponentView::unmountChild(RngtkView* child, int /*index*/) {
  const auto it = std::ranges::find(children_, child, &Child::view);
  if (it == children_.end()) {
    return;
  }
  GtkWidget* row = it->row;
  children_.erase(it);
  isApplyingSelection_ = true;
  gtk_list_box_remove(listBox_, row);
  isApplyingSelection_ = false;
}

void ListBoxComponentView::handleCommand(
    const std::string& commandName,
    const folly::dynamic& args) {
  if (commandName == "applySelection") {
    applySelection();
  } else {
    ComponentView::handleCommand(commandName, args);
  }
}

void ListBoxComponentView::applySelection() {
  isApplyingSelection_ = true;
  for (const Child& child : children_) {
    if (child.rowView != nullptr) {
      child.rowView->applySelected();
    }
  }
  isApplyingSelection_ = false;
}

void ListBoxComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  const auto& newProps = static_cast<const ListBoxProps&>(*props);
  if (appearance_ != newProps.appearance) {
    if (!appearance_.empty()) {
      gtk_widget_remove_css_class(GTK_WIDGET(listBox_), appearance_.c_str());
    }
    appearance_ = newProps.appearance;
    if (!appearance_.empty()) {
      gtk_widget_add_css_class(GTK_WIDGET(listBox_), appearance_.c_str());
    }
  }
  isApplyingSelection_ = true;
  gtk_list_box_set_selection_mode(
      listBox_, selectionModeOf(newProps.selectionMode));
  isApplyingSelection_ = false;
  applySelection();
}

void ListBoxComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ListBoxComponentView::updateLayoutMetrics(
    const LayoutMetrics& layoutMetrics,
    const LayoutMetrics& /*oldLayoutMetrics*/) {
  if (layoutMetrics.frame.origin != origin_) {
    origin_ = layoutMetrics.frame.origin;
    reportExtents();
  }
}

ListBoxRowComponentView* ListBoxComponentView::rowViewOf(
    GtkListBoxRow* row) const {
  const auto it = std::ranges::find(children_, GTK_WIDGET(row), &Child::row);
  return it != children_.end() ? it->rowView : nullptr;
}

void ListBoxComponentView::onMap(GtkWidget* listBox, gpointer self) {
  auto* list = static_cast<ListBoxComponentView*>(self);
  list->disconnectSurface();
  list->surface_ = gtk_native_get_surface(gtk_widget_get_native(listBox));
  // After GTK's handler, which allocates the surface, and the views'.
  list->layoutHandler_ = g_signal_connect_after(
      list->surface_, "layout", G_CALLBACK(onSurfaceLayout), self);
  list->connectScrollAdjustment();
}

void ListBoxComponentView::onUnmap(GtkWidget* /*listBox*/, gpointer self) {
  auto* list = static_cast<ListBoxComponentView*>(self);
  list->disconnectSurface();
  list->disconnectScrollAdjustment();
}

// GTK gives a list the vertical adjustment of a viewport that holds it, and
// none to a list anything else holds. A list moves its cursor a page of rows
// by it: the list's own has the page of what scrolls it, whatever holds the
// list in it. The viewport scrolls to the row with the focus.
void ListBoxComponentView::connectScrollAdjustment() {
  disconnectScrollAdjustment();
  GtkWidget* scrollable = gtk_widget_get_parent(GTK_WIDGET(listBox_));
  while (scrollable != nullptr && !GTK_IS_SCROLLABLE(scrollable)) {
    scrollable = gtk_widget_get_parent(scrollable);
  }
  if (scrollable == nullptr) {
    return;
  }
  scrollAdjustment_ = GTK_ADJUSTMENT(
      g_object_ref(gtk_scrollable_get_vadjustment(GTK_SCROLLABLE(scrollable))));
  g_signal_connect(
      scrollAdjustment_,
      "changed",
      G_CALLBACK(onScrollAdjustmentChanged),
      this);
  updateAdjustment();
  gtk_list_box_set_adjustment(listBox_, adjustment_);
}

void ListBoxComponentView::disconnectScrollAdjustment() {
  if (scrollAdjustment_ == nullptr) {
    return;
  }
  gtk_list_box_set_adjustment(listBox_, nullptr);
  g_signal_handlers_disconnect_by_data(scrollAdjustment_, this);
  g_clear_object(&scrollAdjustment_);
}

// A copy, which the list scrolls to its cursor's row without scrolling what
// scrolls it, the viewport's to scroll.
void ListBoxComponentView::updateAdjustment() {
  gtk_adjustment_configure(
      adjustment_,
      gtk_adjustment_get_value(scrollAdjustment_),
      gtk_adjustment_get_lower(scrollAdjustment_),
      gtk_adjustment_get_upper(scrollAdjustment_),
      gtk_adjustment_get_step_increment(scrollAdjustment_),
      gtk_adjustment_get_page_increment(scrollAdjustment_),
      gtk_adjustment_get_page_size(scrollAdjustment_));
}

void ListBoxComponentView::onScrollAdjustmentChanged(
    GtkAdjustment* /*scroll*/,
    gpointer self) {
  static_cast<ListBoxComponentView*>(self)->updateAdjustment();
}

void ListBoxComponentView::disconnectSurface() {
  if (surface_ != nullptr) {
    g_signal_handler_disconnect(surface_, layoutHandler_);
    surface_ = nullptr;
  }
}

void ListBoxComponentView::onSurfaceLayout(
    GdkSurface* /*surface*/,
    int /*width*/,
    int /*height*/,
    gpointer self) {
  static_cast<ListBoxComponentView*>(self)->reportExtents();
}

void ListBoxComponentView::reportExtents() {
  if (!gtk_widget_get_mapped(GTK_WIDGET(listBox_))) {
    return;
  }
  // GTK stacks the rows, each with its margins: a row's extent runs from the
  // top of its border box to the top of the next one's, or to the end of the
  // list's content, which leaves no space between them. In what holds the
  // view, from the list's content.
  const graphene_point_t start{};
  graphene_point_t content;
  if (!gtk_widget_compute_point(
          GTK_WIDGET(listBox_), GTK_WIDGET(view_), &start, &content)) {
    return;
  }
  const float base = static_cast<float>(origin_.y) + content.y;
  std::vector<float> tops;
  tops.reserve(children_.size() + 1);
  for (const Child& child : children_) {
    graphene_rect_t bounds;
    if (!gtk_widget_compute_bounds(child.row, GTK_WIDGET(listBox_), &bounds)) {
      return;
    }
    tops.push_back(bounds.origin.y);
  }
  tops.push_back(
      static_cast<float>(gtk_widget_get_height(GTK_WIDGET(listBox_))));
  for (size_t index = 0; index < children_.size(); ++index) {
    if (auto* rowView = children_[index].rowView) {
      rowView->reportExtent(base + tops[index], tops[index + 1] - tops[index]);
    }
  }
}

void ListBoxComponentView::onRowSelected(
    GtkListBox* /*listBox*/,
    GtkListBoxRow* row,
    gpointer self) {
  auto* list = static_cast<ListBoxComponentView*>(self);
  if (list->isApplyingSelection_) {
    return;
  }
  // Only a selection other than the props', a person's: a row applying its
  // props selects itself too, which the app must not hear of as a person's,
  // or the two go back and forth while a person's selections are on their
  // way to it.
  if (row == nullptr) {
    const bool selectedByProps =
        std::ranges::any_of(list->children_, [](const Child& child) {
          return child.rowView != nullptr && child.rowView->isSelectedByProps();
        });
    if (const auto* emitter = list->eventEmitterAs<ListBoxEventEmitter>();
        emitter != nullptr && selectedByProps) {
      emitter->onUnselect();
    }
    return;
  }
  if (auto* rowView = list->rowViewOf(row);
      rowView != nullptr && !rowView->isSelectedByProps()) {
    rowView->selected();
  }
}

void ListBoxComponentView::onRowActivated(
    GtkListBox* /*listBox*/,
    GtkListBoxRow* row,
    gpointer self) {
  if (auto* rowView =
          static_cast<ListBoxComponentView*>(self)->rowViewOf(row)) {
    rowView->activated();
  }
}

} // namespace rngtk
