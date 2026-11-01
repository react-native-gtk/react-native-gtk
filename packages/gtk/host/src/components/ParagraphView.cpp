#include "components/ParagraphView.h"

#include "components/ParagraphComponentView.h"

#include <cstring>
#include <string>

struct _RngtkParagraphView {
  RngtkView parent_instance;
};

namespace {

using rngtk::ParagraphComponentView;

void accessibleInit(GtkAccessibleInterface* iface);
void accessibleTextInit(GtkAccessibleTextInterface* iface);
void accessibleHypertextInit(GtkAccessibleHypertextInterface* iface);

// Its component view, or null once that is gone, while assistive technologies
// may still hold the widget.
ParagraphComponentView* paragraphOf(gpointer view) {
  return static_cast<ParagraphComponentView*>(
      rngtk::componentViewOf(RNGTK_VIEW(view)));
}

} // namespace

G_DEFINE_FINAL_TYPE_WITH_CODE(
    RngtkParagraphView,
    rngtk_paragraph_view,
    RNGTK_TYPE_VIEW,
    G_IMPLEMENT_INTERFACE(GTK_TYPE_ACCESSIBLE, accessibleInit)
        G_IMPLEMENT_INTERFACE(GTK_TYPE_ACCESSIBLE_TEXT, accessibleTextInit)
            G_IMPLEMENT_INTERFACE(
                GTK_TYPE_ACCESSIBLE_HYPERTEXT,
                accessibleHypertextInit))

namespace {

GBytes* toBytes(const std::string& text) {
  // With its terminator, as AT-SPI reads it as a C string.
  return g_bytes_new(text.c_str(), text.size() + 1);
}

// GtkWidget's, which GObject copied to the type's own to start with.
GtkAccessibleInterface* parentAccessibleInterface = nullptr;

// The links, as a GtkLabel's, or otherwise GTK's own children.
GtkAccessible* getFirstAccessibleChild(GtkAccessible* self) {
  auto* paragraph = paragraphOf(self);
  if (paragraph != nullptr && paragraph->linkCount() > 0) {
    return GTK_ACCESSIBLE(g_object_ref(paragraph->link(0)));
  }
  return parentAccessibleInterface->get_first_accessible_child(self);
}

void accessibleInit(GtkAccessibleInterface* iface) {
  parentAccessibleInterface =
      static_cast<GtkAccessibleInterface*>(g_type_interface_peek_parent(iface));
  iface->get_first_accessible_child = getFirstAccessibleChild;
}

GBytes* getContents(GtkAccessibleText* self, unsigned start, unsigned end) {
  auto* paragraph = paragraphOf(self);
  return toBytes(
      paragraph != nullptr ? paragraph->textBetween(start, end) : "");
}

GBytes* getContentsAt(
    GtkAccessibleText* self,
    unsigned offset,
    GtkAccessibleTextGranularity granularity,
    unsigned* start,
    unsigned* end) {
  *start = 0;
  *end = 0;
  auto* paragraph = paragraphOf(self);
  return toBytes(
      paragraph != nullptr ? paragraph->textAt(offset, granularity, start, end)
                           : "");
}

unsigned getCaretPosition(GtkAccessibleText* self) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr ? paragraph->caretPosition() : 0;
}

gboolean getSelection(
    GtkAccessibleText* self,
    gsize* rangeCount,
    GtkAccessibleTextRange** ranges) {
  auto* paragraph = paragraphOf(self);
  GtkAccessibleTextRange range;
  if (paragraph == nullptr || !paragraph->selection(&range)) {
    return FALSE;
  }
  *rangeCount = 1;
  if (ranges != nullptr) {
    *ranges = g_new(GtkAccessibleTextRange, 1);
    **ranges = range;
  }
  return TRUE;
}

gboolean getExtents(
    GtkAccessibleText* self,
    unsigned start,
    unsigned end,
    graphene_rect_t* extents) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr && paragraph->extents(start, end, extents);
}

gboolean getOffset(
    GtkAccessibleText* self,
    const graphene_point_t* point,
    unsigned* offset) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr && paragraph->offsetAt(*point, offset);
}

gboolean setCaretPosition(GtkAccessibleText* self, unsigned offset) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr && paragraph->setSelection(offset, offset);
}

gboolean
setSelection(GtkAccessibleText* self, gsize i, GtkAccessibleTextRange* range) {
  auto* paragraph = paragraphOf(self);
  return i == 0 && paragraph != nullptr &&
      paragraph->setSelection(
          static_cast<unsigned>(range->start),
          static_cast<unsigned>(range->start + range->length));
}

void accessibleTextInit(GtkAccessibleTextInterface* iface) {
  iface->get_contents = getContents;
  iface->get_contents_at = getContentsAt;
  iface->get_caret_position = getCaretPosition;
  iface->get_selection = getSelection;
  iface->get_extents = getExtents;
  iface->get_offset = getOffset;
  iface->set_caret_position = setCaretPosition;
  iface->set_selection = setSelection;
}

unsigned getLinkCount(GtkAccessibleHypertext* self) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr ? paragraph->linkCount() : 0;
}

GtkAccessibleHyperlink* getLink(GtkAccessibleHypertext* self, unsigned index) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr ? paragraph->link(index) : nullptr;
}

unsigned getLinkAt(GtkAccessibleHypertext* self, unsigned offset) {
  auto* paragraph = paragraphOf(self);
  return paragraph != nullptr ? paragraph->linkAt(offset) : G_MAXUINT;
}

void accessibleHypertextInit(GtkAccessibleHypertextInterface* iface) {
  iface->get_n_links = getLinkCount;
  iface->get_link = getLink;
  iface->get_link_at = getLinkAt;
}

gboolean paragraphViewGrabFocus(GtkWidget* widget) {
  GtkRoot* root = gtk_widget_get_root(widget);
  GtkWidget* previous = root != nullptr ? gtk_root_get_focus(root) : nullptr;
  const bool fromInside =
      previous != nullptr && gtk_widget_is_ancestor(previous, widget);
  if (!GTK_WIDGET_CLASS(rngtk_paragraph_view_parent_class)
           ->grab_focus(widget)) {
    return FALSE;
  }
  if (auto* paragraph = paragraphOf(widget);
      paragraph != nullptr && !fromInside) {
    paragraph->focusGrabbed();
  }
  return TRUE;
}

// Tab and Shift+Tab stop on the view, then on each link in it.
gboolean paragraphViewFocus(GtkWidget* widget, GtkDirectionType direction) {
  auto* paragraph = paragraphOf(widget);
  auto* parentClass = GTK_WIDGET_CLASS(rngtk_paragraph_view_parent_class);
  if (paragraph == nullptr) {
    return parentClass->focus(widget, direction);
  }
  if (!gtk_widget_is_focus(widget)) {
    const gboolean moved = parentClass->focus(widget, direction);
    if (moved && gtk_widget_is_focus(widget)) {
      paragraph->focusEntered(direction);
    }
    return moved;
  }
  return paragraph->moveFocus(direction) ||
      parentClass->focus(widget, direction);
}

void paragraphViewStateFlagsChanged(
    GtkWidget* widget,
    GtkStateFlags previousFlags) {
  GTK_WIDGET_CLASS(rngtk_paragraph_view_parent_class)
      ->state_flags_changed(widget, previousFlags);
  const auto changed = gtk_widget_get_state_flags(widget) ^ previousFlags;
  if ((changed & GTK_STATE_FLAG_FOCUSED) != 0) {
    if (auto* paragraph = paragraphOf(widget)) {
      paragraph->focusChanged();
    }
  }
}

void paragraphViewSizeAllocate(
    GtkWidget* widget,
    int width,
    int height,
    int baseline) {
  GTK_WIDGET_CLASS(rngtk_paragraph_view_parent_class)
      ->size_allocate(widget, width, height, baseline);
  if (auto* paragraph = paragraphOf(widget)) {
    paragraph->presentMenu();
  }
}

void copyAction(GtkWidget* widget, const char* /*name*/, GVariant* /*target*/) {
  if (auto* paragraph = paragraphOf(widget)) {
    paragraph->copySelection();
  }
}

void selectAllAction(
    GtkWidget* widget,
    const char* /*name*/,
    GVariant* /*target*/) {
  if (auto* paragraph = paragraphOf(widget)) {
    paragraph->selectAll();
  }
}

void menuAction(GtkWidget* widget, const char* /*name*/, GVariant* /*target*/) {
  if (auto* paragraph = paragraphOf(widget)) {
    paragraph->showMenu(std::nullopt);
  }
}

gboolean moveCursorBinding(GtkWidget* widget, GVariant* arguments, gpointer) {
  auto* paragraph = paragraphOf(widget);
  if (paragraph == nullptr) {
    return FALSE;
  }
  int step = 0;
  int count = 0;
  gboolean extend = FALSE;
  g_variant_get(arguments, "(iib)", &step, &count, &extend);
  return paragraph->moveCursor(
      static_cast<ParagraphComponentView::CursorStep>(step),
      count,
      extend != FALSE);
}

// The key moves the cursor, and with Shift extends the selection.
void addMoveBinding(
    GtkWidgetClass* widgetClass,
    guint key,
    GdkModifierType modifiers,
    ParagraphComponentView::CursorStep step,
    int count) {
  for (const bool extend : {false, true}) {
    gtk_widget_class_add_binding(
        widgetClass,
        key,
        static_cast<GdkModifierType>(
            modifiers | (extend ? GDK_SHIFT_MASK : GdkModifierType{})),
        moveCursorBinding,
        "(iib)",
        static_cast<int>(step),
        count,
        static_cast<gboolean>(extend));
  }
}

} // namespace

static void rngtk_paragraph_view_class_init(RngtkParagraphViewClass* klass) {
  using Step = ParagraphComponentView::CursorStep;
  auto* widgetClass = GTK_WIDGET_CLASS(klass);
  // As themes style a selection in a label, which only some style elsewhere.
  gtk_widget_class_set_css_name(widgetClass, "label");
  widgetClass->grab_focus = paragraphViewGrabFocus;
  widgetClass->focus = paragraphViewFocus;
  widgetClass->state_flags_changed = paragraphViewStateFlagsChanged;
  widgetClass->size_allocate = paragraphViewSizeAllocate;

  gtk_widget_class_install_action(
      widgetClass, "clipboard.copy", nullptr, copyAction);
  gtk_widget_class_install_action(
      widgetClass, "selection.select-all", nullptr, selectAllAction);
  gtk_widget_class_install_action(
      widgetClass, "menu.popup", nullptr, menuAction);

  // As a GtkLabel's.
  const auto none = GdkModifierType{};
  addMoveBinding(widgetClass, GDK_KEY_Left, none, Step::Character, -1);
  addMoveBinding(widgetClass, GDK_KEY_Right, none, Step::Character, 1);
  addMoveBinding(widgetClass, GDK_KEY_Left, GDK_CONTROL_MASK, Step::Word, -1);
  addMoveBinding(widgetClass, GDK_KEY_Right, GDK_CONTROL_MASK, Step::Word, 1);
  addMoveBinding(widgetClass, GDK_KEY_Home, none, Step::LineEnd, -1);
  addMoveBinding(widgetClass, GDK_KEY_End, none, Step::LineEnd, 1);
  addMoveBinding(
      widgetClass, GDK_KEY_Home, GDK_CONTROL_MASK, Step::TextEnd, -1);
  addMoveBinding(widgetClass, GDK_KEY_End, GDK_CONTROL_MASK, Step::TextEnd, 1);
  gtk_widget_class_add_binding_action(
      widgetClass, GDK_KEY_c, GDK_CONTROL_MASK, "clipboard.copy", nullptr);
  gtk_widget_class_add_binding_action(
      widgetClass, GDK_KEY_Insert, GDK_CONTROL_MASK, "clipboard.copy", nullptr);
  gtk_widget_class_add_binding_action(
      widgetClass,
      GDK_KEY_a,
      GDK_CONTROL_MASK,
      "selection.select-all",
      nullptr);
  gtk_widget_class_add_binding_action(
      widgetClass, GDK_KEY_F10, GDK_SHIFT_MASK, "menu.popup", nullptr);
  gtk_widget_class_add_binding_action(
      widgetClass, GDK_KEY_Menu, none, "menu.popup", nullptr);
}

static void rngtk_paragraph_view_init(RngtkParagraphView* view) {
  // Until the text can be selected, and has a selection to copy.
  for (const char* action :
       {"clipboard.copy", "selection.select-all", "menu.popup"}) {
    gtk_widget_action_set_enabled(GTK_WIDGET(view), action, FALSE);
  }
}
