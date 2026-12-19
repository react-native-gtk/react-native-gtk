#include "ListBoxRowComponentView.h"

#include <glog/logging.h>
#include <rngtk/Slot.h>

// The row of a spacer: a GtkListBoxRow whose CSS name is its own, so no theme
// styles it as a row, which assistive technologies read as no item of the
// list, as GTK's headers of rows, but by what it holds.
G_DECLARE_FINAL_TYPE(
    RngtkListBoxSpacer,
    rngtk_list_box_spacer,
    RNGTK,
    LIST_BOX_SPACER,
    GtkListBoxRow)

struct _RngtkListBoxSpacer {
  GtkListBoxRow parent_instance;
};

G_DEFINE_FINAL_TYPE(
    RngtkListBoxSpacer,
    rngtk_list_box_spacer,
    GTK_TYPE_LIST_BOX_ROW)

static void rngtk_list_box_spacer_class_init(RngtkListBoxSpacerClass* klass) {
  gtk_widget_class_set_css_name(GTK_WIDGET_CLASS(klass), "spacer");
  gtk_widget_class_set_accessible_role(
      GTK_WIDGET_CLASS(klass), GTK_ACCESSIBLE_ROLE_GENERIC);
}

static void rngtk_list_box_spacer_init(RngtkListBoxSpacer* spacer) {
  gtk_list_box_row_set_activatable(GTK_LIST_BOX_ROW(spacer), FALSE);
  gtk_list_box_row_set_selectable(GTK_LIST_BOX_ROW(spacer), FALSE);
  gtk_widget_set_focusable(GTK_WIDGET(spacer), FALSE);
}

namespace rngtk::widgets {

using namespace facebook::react;

ListBoxRowComponentView::ListBoxRowComponentView(RngtkView* view, bool spacer)
    : ComponentView(view),
      row_(GTK_LIST_BOX_ROW(g_object_ref_sink(
          spacer ? g_object_new(rngtk_list_box_spacer_get_type(), nullptr)
                 : gtk_list_box_row_new()))),
      spacer_(spacer),
      // As wide as the row; as tall as what it holds, which the row centers.
      child_({.vertical = GTK_ALIGN_CENTER}, [this](GtkWidget* child) {
        gtk_list_box_row_set_child(row_, child);
      }) {
  sizedByGtk_.setContainerChild(GTK_WIDGET(row_));
  if (!spacer_) {
    g_signal_connect(row_, "notify::parent", G_CALLBACK(onParentChanged), this);
    focusWatch_ = std::make_unique<KeyboardFocusWatch>(
        GTK_WIDGET(row_), /*withinWidget=*/true, [this](bool focused) {
          if (const auto* emitter = eventEmitterAs<GtkListBoxRowEventEmitter>();
              focused && emitter != nullptr) {
            emitter->onFocusEnter({});
          }
        });
  }
}

ListBoxRowComponentView::~ListBoxRowComponentView() {
  disconnectList();
  g_signal_handlers_disconnect_by_data(row_, this);
  child_.set(nullptr);
  sizedByGtk_.setContainerChild(nullptr);
  focusWatch_.reset();
  g_clear_object(&row_);
}

void ListBoxRowComponentView::mountChild(RngtkView* child, int /*index*/) {
  if (slotName(child) != "child" || child_.get() != nullptr) {
    LOG(WARNING) << "A ListBoxRow's child must be its one slot";
    return;
  }
  child_.set(child);
}

void ListBoxRowComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child == child_.get()) {
    child_.set(nullptr);
  }
}

void ListBoxRowComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  if (spacer_) {
    return;
  }
  const auto& newProps = static_cast<const GtkListBoxRowProps&>(*props);
  gtk_list_box_row_set_selectable(row_, newProps.selectable);
  gtk_list_box_row_set_activatable(row_, newProps.activatable);
  selectedByProps_ = newProps.selected;
  applySelected();
}

void ListBoxRowComponentView::updateState(
    const State::Shared& state,
    const State::Shared& /*oldState*/) {
  sizedByGtk_.updateState(state);
}

void ListBoxRowComponentView::applySelected() {
  GtkWidget* list = gtk_widget_get_parent(GTK_WIDGET(row_));
  if (spacer_ || list == nullptr ||
      gtk_list_box_row_is_selected(row_) == selectedByProps_) {
    return;
  }
  if (selectedByProps_) {
    gtk_list_box_select_row(GTK_LIST_BOX(list), row_);
  } else {
    gtk_list_box_unselect_row(GTK_LIST_BOX(list), row_);
  }
}

void ListBoxRowComponentView::reportExtent(float offset, float length) {
  if (offset == offset_ && length == length_) {
    return;
  }
  offset_ = offset;
  length_ = length;
  if (const auto* emitter = eventEmitterAs<GtkListBoxRowEventEmitter>()) {
    emitter->onExtentChange({.offset = offset, .length = length});
  }
}

void ListBoxRowComponentView::selected() {
  if (const auto* emitter = eventEmitterAs<GtkListBoxRowEventEmitter>()) {
    emitter->onSelect({});
  }
}

void ListBoxRowComponentView::onParentChanged(
    GObject* /*row*/,
    GParamSpec* /*pspec*/,
    gpointer self) {
  auto* rowView = static_cast<ListBoxRowComponentView*>(self);
  rowView->disconnectList();
  GtkWidget* parent = gtk_widget_get_parent(GTK_WIDGET(rowView->row_));
  if (parent == nullptr || !GTK_IS_LIST_BOX(parent)) {
    return;
  }
  rowView->list_ = GTK_LIST_BOX(parent);
  g_signal_connect(
      rowView->list_, "row-activated", G_CALLBACK(onRowActivated), self);
}

void ListBoxRowComponentView::disconnectList() {
  if (list_ != nullptr) {
    g_signal_handlers_disconnect_by_data(list_, this);
    list_ = nullptr;
  }
}

void ListBoxRowComponentView::onRowActivated(
    GtkListBox* /*list*/,
    GtkListBoxRow* row,
    gpointer self) {
  auto* rowView = static_cast<ListBoxRowComponentView*>(self);
  if (row != rowView->row_) {
    return;
  }
  if (const auto* emitter =
          rowView->eventEmitterAs<GtkListBoxRowEventEmitter>()) {
    emitter->onActivate({});
  }
}

} // namespace rngtk::widgets
