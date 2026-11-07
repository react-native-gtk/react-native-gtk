#include "components/ListBoxRowComponentView.h"

#include <glog/logging.h>
#include <react/renderer/core/propsConversions.h>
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

namespace rngtk {

using namespace facebook::react;

const char ListBoxRowComponentName[] = "GtkListBoxRow";
const char ListBoxSpacerComponentName[] = "GtkListBoxSpacer";

ListBoxRowProps::ListBoxRowProps(
    const PropsParserContext& context,
    const ListBoxRowProps& sourceProps,
    const RawProps& rawProps)
    : ViewProps(context, sourceProps, rawProps),
      selected(convertRawProp(
          context,
          rawProps,
          "selected",
          sourceProps.selected,
          false)),
      selectable(convertRawProp(
          context,
          rawProps,
          "selectable",
          sourceProps.selectable,
          true)),
      activatable(convertRawProp(
          context,
          rawProps,
          "activatable",
          sourceProps.activatable,
          true)) {}

void ListBoxRowEventEmitter::onSelect() const {
  dispatchEvent("select");
}

void ListBoxRowEventEmitter::onActivate() const {
  dispatchEvent("activate");
}

void ListBoxRowEventEmitter::onExtentChange(float offset, float length)
    const {
  dispatchEvent("extentChange", [=](facebook::jsi::Runtime& runtime) {
    auto payload = facebook::jsi::Object(runtime);
    payload.setProperty(runtime, "offset", offset);
    payload.setProperty(runtime, "length", length);
    return payload;
  });
}

void ListBoxRowEventEmitter::onFocusEnter() const {
  dispatchEvent("focusEnter");
}

ListBoxRowComponentView::ListBoxRowComponentView(RngtkView* view, bool spacer)
    : ComponentView(view),
      row_(GTK_LIST_BOX_ROW(g_object_ref_sink(
          spacer ? g_object_new(rngtk_list_box_spacer_get_type(), nullptr)
                 : gtk_list_box_row_new()))),
      spacer_(spacer) {
  sizedByGtk_.setContainerChild(GTK_WIDGET(row_));
  if (!spacer_) {
    focusController_ = gtk_event_controller_focus_new();
    g_signal_connect(
        focusController_, "enter", G_CALLBACK(onFocusEnter), this);
    gtk_widget_add_controller(GTK_WIDGET(row_), focusController_);
  }
}

ListBoxRowComponentView::~ListBoxRowComponentView() {
  setChild(nullptr);
  sizedByGtk_.setContainerChild(nullptr);
  if (focusController_ != nullptr) {
    g_signal_handlers_disconnect_by_data(focusController_, this);
  }
  g_object_unref(row_);
}

void ListBoxRowComponentView::mountChild(RngtkView* child, int /*index*/) {
  if (slotName(child) != "child" || child_ != nullptr) {
    LOG(WARNING) << "A ListBoxRow's child must be its one slot";
    return;
  }
  setChild(child);
}

void ListBoxRowComponentView::unmountChild(RngtkView* child, int /*index*/) {
  if (child == child_) {
    setChild(nullptr);
  }
}

void ListBoxRowComponentView::setChild(RngtkView* child) {
  if (child_ != nullptr) {
    gtk_list_box_row_set_child(row_, nullptr);
    gtk_widget_set_valign(GTK_WIDGET(child_), GTK_ALIGN_FILL);
  }
  child_ = child;
  if (child_ != nullptr) {
    // As wide as the row; as tall as what it holds, which the row centers.
    gtk_widget_set_valign(GTK_WIDGET(child_), GTK_ALIGN_CENTER);
    gtk_list_box_row_set_child(row_, GTK_WIDGET(child_));
  }
}

void ListBoxRowComponentView::updateProps(
    const Props::Shared& props,
    const Props::Shared& /*oldProps*/) {
  if (spacer_) {
    return;
  }
  const auto& newProps = static_cast<const ListBoxRowProps&>(*props);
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
  if (const auto* emitter = eventEmitterAs<ListBoxRowEventEmitter>()) {
    emitter->onExtentChange(offset, length);
  }
}

void ListBoxRowComponentView::selected() {
  if (const auto* emitter = eventEmitterAs<ListBoxRowEventEmitter>()) {
    emitter->onSelect();
  }
}

void ListBoxRowComponentView::activated() {
  if (const auto* emitter = eventEmitterAs<ListBoxRowEventEmitter>()) {
    emitter->onActivate();
  }
}

void ListBoxRowComponentView::onFocusEnter(
    GtkEventControllerFocus* /*controller*/,
    gpointer self) {
  auto* row = static_cast<ListBoxRowComponentView*>(self);
  if (const auto* emitter = row->eventEmitterAs<ListBoxRowEventEmitter>()) {
    emitter->onFocusEnter();
  }
}

} // namespace rngtk
