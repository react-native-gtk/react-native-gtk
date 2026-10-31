#include "components/textinput/SingleLineTextInputEditor.h"

namespace rngtk {

using namespace facebook::react;

SingleLineTextInputEditor::SingleLineTextInputEditor(Delegate& delegate)
    : TextInputEditor(
          // A text box to assistive technologies, as a GtkEntry, which holds
          // a GtkText, is: a GtkText alone has no role.
          GTK_WIDGET(g_object_new(
              GTK_TYPE_TEXT,
              "accessible-role",
              GTK_ACCESSIBLE_ROLE_TEXT_BOX,
              nullptr)),
          delegate) {
  // React Native sizes the editor, not a number of characters.
  gtk_editable_set_width_chars(GTK_EDITABLE(gtkText()), 0);
  // Takes the baseline it is allocated with, which centers its line.
  gtk_widget_set_valign(widget(), GTK_ALIGN_BASELINE_FILL);
  connect(widget(), "changed", G_CALLBACK(onChanged));
  connect(widget(), "notify::cursor-position", G_CALLBACK(onSelectionNotify));
  connect(widget(), "notify::selection-bound", G_CALLBACK(onSelectionNotify));
  connect(widget(), "activate", G_CALLBACK(onActivate));
}

std::string SingleLineTextInputEditor::text() const {
  return gtk_editable_get_text(GTK_EDITABLE(gtkText()));
}

void SingleLineTextInputEditor::setText(const std::string& text) {
  gtk_editable_set_text(GTK_EDITABLE(gtkText()), text.c_str());
}

std::pair<int, int> SingleLineTextInputEditor::selection() const {
  int start = 0;
  int end = 0;
  if (!gtk_editable_get_selection_bounds(
          GTK_EDITABLE(gtkText()), &start, &end)) {
    start = end = gtk_editable_get_position(GTK_EDITABLE(gtkText()));
  }
  return {start, end};
}

void SingleLineTextInputEditor::setSelection(int start, int end) {
  gtk_editable_select_region(GTK_EDITABLE(gtkText()), start, end);
}

void SingleLineTextInputEditor::setEditable(bool editable) {
  gtk_editable_set_editable(GTK_EDITABLE(gtkText()), editable);
}

void SingleLineTextInputEditor::setInputPurpose(
    GtkInputPurpose purpose,
    GtkInputHints hints) {
  gtk_text_set_input_purpose(gtkText(), purpose);
  gtk_text_set_input_hints(gtkText(), hints);
}

void SingleLineTextInputEditor::setSecureTextEntry(bool secureTextEntry) {
  gtk_text_set_visibility(gtkText(), !secureTextEntry);
  gtk_text_set_input_purpose(
      gtkText(),
      secureTextEntry ? GTK_INPUT_PURPOSE_PASSWORD
                      : GTK_INPUT_PURPOSE_FREE_FORM);
}

void SingleLineTextInputEditor::setMaxLength(int maxLength) {
  gtk_text_set_max_length(gtkText(), maxLength);
}

void SingleLineTextInputEditor::setTextAttributes(
    PangoAttrList* attributes,
    TextAlignment alignment) {
  gtk_text_set_attributes(gtkText(), attributes);
  gtk_editable_set_alignment(
      GTK_EDITABLE(gtkText()),
      alignment == TextAlignment::Center      ? 0.5F
          : alignment == TextAlignment::Right ? 1.0F
                                              : 0.0F);
}

void SingleLineTextInputEditor::focus() {
  gtk_text_grab_focus_without_selecting(gtkText());
}

void SingleLineTextInputEditor::onChanged(
    GtkEditable* /*editable*/,
    gpointer editor) {
  static_cast<SingleLineTextInputEditor*>(editor)
      ->delegate_.textInputDidChange();
}

void SingleLineTextInputEditor::onSelectionNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer editor) {
  static_cast<SingleLineTextInputEditor*>(editor)
      ->delegate_.textInputDidChangeSelection();
}

void SingleLineTextInputEditor::onActivate(GtkText* /*text*/, gpointer editor) {
  static_cast<SingleLineTextInputEditor*>(editor)
      ->delegate_.textInputShouldReturn();
}

} // namespace rngtk
