#include "components/textinput/MultilineTextInputEditor.h"

#include <optional>

namespace rngtk {

using namespace facebook::react;

namespace {

GdkRGBA toGdkRGBA(const PangoColor& color, guint16 alpha) {
  return GdkRGBA{
      .red = color.red / 65535.0F,
      .green = color.green / 65535.0F,
      .blue = color.blue / 65535.0F,
      .alpha = alpha / 65535.0F};
}

// GtkTextView has no attribute list, so the attributes that apply to a whole
// text become properties of a tag.
void setTagFromAttributes(GtkTextTag* tag, PangoAttrList* attributes) {
  std::optional<PangoColor> foreground;
  guint16 foregroundAlpha = 65535;
  GSList* list = pango_attr_list_get_attributes(attributes);
  for (GSList* item = list; item != nullptr; item = item->next) {
    auto* attribute = static_cast<PangoAttribute*>(item->data);
    switch (attribute->klass->type) {
      case PANGO_ATTR_FONT_DESC:
        g_object_set(
            tag,
            "font-desc",
            reinterpret_cast<PangoAttrFontDesc*>(attribute)->desc,
            nullptr);
        break;
      case PANGO_ATTR_FOREGROUND:
        foreground = reinterpret_cast<PangoAttrColor*>(attribute)->color;
        break;
      case PANGO_ATTR_FOREGROUND_ALPHA:
        foregroundAlpha = static_cast<guint16>(
            reinterpret_cast<PangoAttrInt*>(attribute)->value);
        break;
      case PANGO_ATTR_LETTER_SPACING:
        g_object_set(
            tag,
            "letter-spacing",
            reinterpret_cast<PangoAttrInt*>(attribute)->value,
            nullptr);
        break;
      case PANGO_ATTR_UNDERLINE:
        g_object_set(
            tag,
            "underline",
            reinterpret_cast<PangoAttrInt*>(attribute)->value,
            nullptr);
        break;
      case PANGO_ATTR_STRIKETHROUGH:
        g_object_set(
            tag,
            "strikethrough",
            reinterpret_cast<PangoAttrInt*>(attribute)->value != 0,
            nullptr);
        break;
      default:
        break;
    }
  }
  g_slist_free_full(
      list, reinterpret_cast<GDestroyNotify>(pango_attribute_destroy));
  if (foreground) {
    const GdkRGBA color = toGdkRGBA(*foreground, foregroundAlpha);
    g_object_set(tag, "foreground-rgba", &color, nullptr);
  }
}

// A scrolled window that scrolls a new GtkTextView, which wraps its lines.
// The keyboard focus goes only to the text view.
GtkWidget* newScrolledTextView() {
  GtkWidget* scrolledWindow = gtk_scrolled_window_new();
  gtk_widget_set_focusable(scrolledWindow, FALSE);
  gtk_scrolled_window_set_policy(
      GTK_SCROLLED_WINDOW(scrolledWindow),
      GTK_POLICY_NEVER,
      GTK_POLICY_AUTOMATIC);
  GtkWidget* textView = gtk_text_view_new();
  gtk_text_view_set_wrap_mode(GTK_TEXT_VIEW(textView), GTK_WRAP_WORD_CHAR);
  gtk_widget_add_css_class(textView, "rngtk-text-input");
  gtk_scrolled_window_set_child(GTK_SCROLLED_WINDOW(scrolledWindow), textView);
  return scrolledWindow;
}

} // namespace

MultilineTextInputEditor::MultilineTextInputEditor(Delegate& delegate)
    : TextInputEditor(newScrolledTextView(), delegate),
      textView_(GTK_TEXT_VIEW(
          gtk_scrolled_window_get_child(GTK_SCROLLED_WINDOW(widget())))),
      textTag_(gtk_text_buffer_create_tag(buffer(), nullptr, nullptr)) {
  connect(buffer(), "changed", G_CALLBACK(onChanged));
  connect(buffer(), "notify::cursor-position", G_CALLBACK(onSelectionNotify));
  connect(buffer(), "mark-set", G_CALLBACK(onMarkSet));
}

std::string MultilineTextInputEditor::text() const {
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_bounds(buffer(), &start, &end);
  g_autofree gchar* text =
      gtk_text_buffer_get_text(buffer(), &start, &end, FALSE);
  return text;
}

void MultilineTextInputEditor::setText(const std::string& text) {
  gtk_text_buffer_set_text(
      buffer(), text.c_str(), static_cast<int>(text.size()));
}

std::pair<int, int> MultilineTextInputEditor::selection() const {
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_selection_bounds(buffer(), &start, &end);
  return {gtk_text_iter_get_offset(&start), gtk_text_iter_get_offset(&end)};
}

void MultilineTextInputEditor::setSelection(int start, int end) {
  GtkTextIter startIter;
  GtkTextIter endIter;
  gtk_text_buffer_get_iter_at_offset(buffer(), &startIter, start);
  gtk_text_buffer_get_iter_at_offset(buffer(), &endIter, end);
  // The cursor goes to the end.
  gtk_text_buffer_select_range(buffer(), &endIter, &startIter);
}

void MultilineTextInputEditor::setInputPurpose(
    GtkInputPurpose purpose,
    GtkInputHints hints) {
  gtk_text_view_set_input_purpose(textView_, purpose);
  gtk_text_view_set_input_hints(textView_, hints);
}

void MultilineTextInputEditor::setEditable(bool editable) {
  gtk_text_view_set_editable(textView_, editable);
  gtk_text_view_set_cursor_visible(textView_, editable);
}

void MultilineTextInputEditor::setTextAttributes(
    PangoAttrList* attributes,
    TextAlignment alignment) {
  setTagFromAttributes(textTag_, attributes);
  applyTextTag();
  // GTK aligns each paragraph by its own text's direction, where left is its
  // start, as Android's EditText does by default.
  gtk_text_view_set_justification(
      textView_,
      alignment == TextAlignment::Center ? GTK_JUSTIFY_CENTER
          : alignment == TextAlignment::Right || alignment == TextAlignment::End
          ? GTK_JUSTIFY_RIGHT
          : alignment == TextAlignment::Justified ? GTK_JUSTIFY_FILL
                                                  : GTK_JUSTIFY_LEFT);
}

void MultilineTextInputEditor::focus() {
  gtk_widget_grab_focus(GTK_WIDGET(textView_));
}

// Return starts a new line unless it submits; Shift Return always does.
bool MultilineTextInputEditor::handleReturn(GdkModifierType state) {
  return (state & GDK_SHIFT_MASK) == 0 && delegate_.textInputShouldReturn();
}

void MultilineTextInputEditor::applyTextTag() {
  GtkTextIter start;
  GtkTextIter end;
  gtk_text_buffer_get_bounds(buffer(), &start, &end);
  gtk_text_buffer_apply_tag(buffer(), textTag_, &start, &end);
}

void MultilineTextInputEditor::onChanged(
    GtkTextBuffer* /*buffer*/,
    gpointer editor) {
  auto* self = static_cast<MultilineTextInputEditor*>(editor);
  self->applyTextTag();
  self->delegate_.textInputDidChange();
  // GtkTextView moves its cursor without notifying while typing, and
  // JavaScript expects the selection after the change.
  self->delegate_.textInputDidChangeSelection();
}

void MultilineTextInputEditor::onSelectionNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer editor) {
  static_cast<MultilineTextInputEditor*>(editor)
      ->delegate_.textInputDidChangeSelection();
}

void MultilineTextInputEditor::onMarkSet(
    GtkTextBuffer* buffer,
    GtkTextIter* /*location*/,
    GtkTextMark* mark,
    gpointer editor) {
  if (mark == gtk_text_buffer_get_selection_bound(buffer)) {
    static_cast<MultilineTextInputEditor*>(editor)
        ->delegate_.textInputDidChangeSelection();
  }
}

} // namespace rngtk
