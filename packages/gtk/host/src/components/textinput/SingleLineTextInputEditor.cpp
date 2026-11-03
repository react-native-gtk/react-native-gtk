#include "components/textinput/SingleLineTextInputEditor.h"

namespace rngtk {

using namespace facebook::react;

namespace {

GtkWidget* createWidget(const EntryType* entryType) {
  if (entryType != nullptr) {
    return entryType->create();
  }
  // A text box to assistive technologies, as a GtkEntry, which holds a GtkText,
  // is: a GtkText alone has no role.
  return GTK_WIDGET(g_object_new(
      GTK_TYPE_TEXT, "accessible-role", GTK_ACCESSIBLE_ROLE_TEXT_BOX, nullptr));
}

// GTK's own theme styles a GtkText's selection only in a GtkEntry, so it would
// have no background, and its text would draw twice, heavier. Below every
// theme, so one that styles it keeps its own. Once for the display.
void addSelectionFallbackStyle(GdkDisplay* display) {
  static bool added = false;
  if (added) {
    return;
  }
  added = true;
  GtkCssProvider* provider = gtk_css_provider_new();
  gtk_css_provider_load_from_string(
      provider,
      "text > selection {"
      " background-color: alpha(@theme_fg_color, 0.1);"
      " color: transparent; }\n"
      "text > selection:focus-within {"
      " background-color: alpha(@theme_selected_bg_color, 0.3); }");
  gtk_style_context_add_provider_for_display(
      display,
      GTK_STYLE_PROVIDER(provider),
      GTK_STYLE_PROVIDER_PRIORITY_FALLBACK);
  g_object_unref(provider);
}

} // namespace

Size entryNaturalSize(const EntryType& type) {
  GtkWidget* widget = g_object_ref_sink(type.create());
  int width = 0;
  int height = 0;
  gtk_widget_measure(
      widget,
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      nullptr,
      &width,
      nullptr,
      nullptr);
  gtk_widget_measure(
      widget,
      GTK_ORIENTATION_VERTICAL,
      width,
      nullptr,
      &height,
      nullptr,
      nullptr);
  g_object_unref(widget);
  return {
      .width = static_cast<Float>(width), .height = static_cast<Float>(height)};
}

SingleLineTextInputEditor::SingleLineTextInputEditor(
    const EntryType* entryType,
    Delegate& delegate)
    : TextInputEditor(createWidget(entryType), delegate),
      entryType_(
          entryType != nullptr ? std::optional(*entryType) : std::nullopt) {
  addSelectionFallbackStyle(gtk_widget_get_display(widget()));
  // An entry edits through the GtkText it delegates to.
  GtkEditable* inner = gtk_editable_get_delegate(GTK_EDITABLE(widget()));
  text_ = GTK_TEXT(inner != nullptr ? inner : GTK_EDITABLE(widget()));
  // React Native sizes the editor, not a number of characters.
  gtk_editable_set_width_chars(GTK_EDITABLE(gtkText()), 0);
  if (!isEntry()) {
    // Takes the baseline it is allocated with, which centers its line.
    gtk_widget_set_valign(widget(), GTK_ALIGN_BASELINE_FILL);
  }
  connect(gtkText(), "changed", G_CALLBACK(onChanged));
  connect(gtkText(), "notify::cursor-position", G_CALLBACK(onSelectionNotify));
  connect(gtkText(), "notify::selection-bound", G_CALLBACK(onSelectionNotify));
  connect(gtkText(), "activate", G_CALLBACK(onActivate));
}

GtkAccessible* SingleLineTextInputEditor::accessibleTextBox() const {
  return entryType_ && !entryType_->isTextBoxItsText
      ? GTK_ACCESSIBLE(widget())
      : GTK_ACCESSIBLE(gtkText());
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
  // What assistive technologies read, of an entry rather than its GtkText,
  // which says it of itself.
  if (accessibleTextBox() != GTK_ACCESSIBLE(gtkText())) {
    gtk_accessible_update_property(
        accessibleTextBox(), GTK_ACCESSIBLE_PROPERTY_READ_ONLY, !editable, -1);
  }
}

void SingleLineTextInputEditor::setInputPurpose(
    GtkInputPurpose purpose,
    GtkInputHints hints) {
  gtk_text_set_input_purpose(gtkText(), purpose);
  gtk_text_set_input_hints(gtkText(), hints);
}

void SingleLineTextInputEditor::setSecureTextEntry(bool secureTextEntry) {
  // Its peek icon decides what shows, whichever props come after.
  if (entryType_ && entryType_->hidesText) {
    return;
  }
  gtk_text_set_visibility(gtkText(), !secureTextEntry);
  gtk_text_set_input_purpose(
      gtkText(),
      secureTextEntry ? GTK_INPUT_PURPOSE_PASSWORD
                      : GTK_INPUT_PURPOSE_FREE_FORM);
}

void SingleLineTextInputEditor::setPlaceholder(const std::string& placeholder) {
  if (entryType_ && entryType_->setPlaceholder != nullptr) {
    entryType_->setPlaceholder(widget(), placeholder.c_str());
    return;
  }
  gtk_text_set_placeholder_text(
      gtkText(), placeholder.empty() ? nullptr : placeholder.c_str());
}

void SingleLineTextInputEditor::setMaxLength(int maxLength) {
  gtk_text_set_max_length(gtkText(), maxLength);
}

void SingleLineTextInputEditor::setTextAttributes(
    PangoAttrList* attributes,
    TextAlignment alignment) {
  // An entry's text is the theme's.
  if (!isEntry()) {
    gtk_text_set_attributes(gtkText(), attributes);
  }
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
