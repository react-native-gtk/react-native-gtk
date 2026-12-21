#include "components/textinput/SingleLineTextInputEditor.h"

#include <algorithm>
#include <limits>
#include <utility>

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
  g_autoptr(GtkCssProvider) provider = gtk_css_provider_new();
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
}

} // namespace

SingleLineTextInputEditor::SingleLineTextInputEditor(
    const EntryType* entryType,
    Delegate& delegate,
    std::shared_ptr<const TextLayoutManager> textLayoutManager)
    : TextInputEditor(
          createWidget(entryType),
          delegate,
          std::move(textLayoutManager)),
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
  // Before the text changes, so its runs change first.
  connect(gtkText(), "insert-text", G_CALLBACK(onInsertText));
  connect(gtkText(), "delete-text", G_CALLBACK(onDeleteText));
  connect(gtkText(), "changed", G_CALLBACK(onChanged));
  connect(gtkText(), "notify::cursor-position", G_CALLBACK(onSelectionNotify));
  connect(gtkText(), "notify::selection-bound", G_CALLBACK(onSelectionNotify));
  connect(gtkText(), "activate", G_CALLBACK(onActivate));
}

SingleLineTextInputEditor::~SingleLineTextInputEditor() {
  g_clear_pointer(&attributes_, pango_attr_list_unref);
}

GtkAccessible* SingleLineTextInputEditor::accessibleTextBox() const {
  return entryType_ && !entryType_->isTextBoxItsText
      ? GTK_ACCESSIBLE(widget())
      : GTK_ACCESSIBLE(gtkText());
}

std::string SingleLineTextInputEditor::text() const {
  return gtk_editable_get_text(GTK_EDITABLE(gtkText()));
}

void SingleLineTextInputEditor::setAttributedString(
    const AttributedString& attributedString) {
  if (const auto string = attributedString.getString(); string != text()) {
    gtk_editable_set_text(GTK_EDITABLE(gtkText()), string.c_str());
  } else if (gtk_editable_get_enable_undo(GTK_EDITABLE(gtkText()))) {
    // The undo history keeps text only: a restyle clears it, as new text
    // does, so that undoing never removes or restores text past it. GtkText
    // clears it when undo is turned off.
    gtk_editable_set_enable_undo(GTK_EDITABLE(gtkText()), FALSE);
    gtk_editable_set_enable_undo(GTK_EDITABLE(gtkText()), TRUE);
  }
  runs_.clear();
  for (const auto& fragment : attributedString.getFragments()) {
    if (const auto length =
            static_cast<int>(g_utf8_strlen(fragment.string.c_str(), -1));
        length > 0) {
      runs_.push_back(
          Run{.length = length, .textAttributes = fragment.textAttributes});
    }
  }
  applyAttributes();
}

AttributedString SingleLineTextInputEditor::attributedString() const {
  AttributedString attributedString;
  attributedString.setBaseTextAttributes(textAttributes_);
  const char* string = gtk_editable_get_text(GTK_EDITABLE(gtkText()));
  const char* start = string;
  for (const auto& run : runs_) {
    const char* end = g_utf8_offset_to_pointer(start, run.length);
    attributedString.appendFragment(
        AttributedString::Fragment{
            .string = std::string(start, end),
            .textAttributes = run.textAttributes.value_or(textAttributes_),
            .parentShadowView = {}});
    start = end;
  }
  return attributedString;
}

void SingleLineTextInputEditor::applyAttributes() {
  // An entry's text is the theme's.
  if (isEntry() || attributes_ == nullptr) {
    return;
  }
  // Hidden text shows other characters than its own, in the base style.
  if (runs_.empty() || !gtk_text_get_visibility(gtkText())) {
    gtk_text_set_attributes(gtkText(), attributes_);
    return;
  }
  g_autoptr(PangoAttrList) attributes = pango_attr_list_new();
  const char* string = gtk_editable_get_text(GTK_EDITABLE(gtkText()));
  const char* start = string;
  for (const auto& run : runs_) {
    const char* end = g_utf8_offset_to_pointer(start, run.length);
    g_autoptr(PangoAttrList) runAttributes = run.textAttributes
        ? createFragmentAttributes(*run.textAttributes, textAttributes_)
        : pango_attr_list_copy(attributes_);
    GSList* list = pango_attr_list_get_attributes(runAttributes);
    for (GSList* item = list; item != nullptr; item = item->next) {
      auto* attribute = static_cast<PangoAttribute*>(item->data);
      attribute->start_index = static_cast<guint>(start - string);
      attribute->end_index = static_cast<guint>(end - string);
      pango_attr_list_insert(attributes, attribute);
    }
    g_slist_free(list);
    start = end;
  }
  gtk_text_set_attributes(gtkText(), attributes);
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

void SingleLineTextInputEditor::setUndoEnabled(bool undoEnabled) {
  // Turning it off clears the history.
  if (gtk_editable_get_enable_undo(GTK_EDITABLE(gtkText())) != undoEnabled) {
    gtk_editable_set_enable_undo(GTK_EDITABLE(gtkText()), undoEnabled);
  }
  // Unlike a GtkTextView's, GtkText's undo and redo actions stay enabled
  // without a history, and take their keys: turned off, the keys reach the
  // window's shortcuts. GtkText never sets their state itself. GTK should, as
  // GtkTextView does: GtkText's gtk_text_history_change_state_cb, which does
  // nothing, would enable them as it can undo and redo. Remove this once the
  // GNOME SDK's GTK does.
  gtk_widget_action_set_enabled(
      GTK_WIDGET(gtkText()), "text.undo", undoEnabled);
  gtk_widget_action_set_enabled(
      GTK_WIDGET(gtkText()), "text.redo", undoEnabled);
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
  applyAttributes();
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
    const TextAttributes& textAttributes,
    PangoAttrList* attributes) {
  textAttributes_ = textAttributes;
  g_clear_pointer(&attributes_, pango_attr_list_unref);
  attributes_ = pango_attr_list_copy(attributes);
  applyAttributes();
  const auto alignment =
      textAttributes.alignment.value_or(TextAlignment::Natural);
  // From the start: GTK mirrors it in a widget laid out right to left, where
  // left and right swap, as on Android and iOS.
  gtk_editable_set_alignment(
      GTK_EDITABLE(gtkText()),
      alignment == TextAlignment::Center ? 0.5F
          : alignment == TextAlignment::Right || alignment == TextAlignment::End
          ? 1.0F
          : 0.0F);
}

void SingleLineTextInputEditor::focus() {
  gtk_text_grab_focus_without_selecting(gtkText());
}

// Inserted text takes the style of the text before it, or at the start, after
// it, as on Android and iOS (_updateTypingAttributes).
void SingleLineTextInputEditor::onInsertText(
    GtkEditable* /*editable*/,
    const char* text,
    int length,
    int* position,
    gpointer editor) {
  auto* self = static_cast<SingleLineTextInputEditor*>(editor);
  // Where GtkEntryBuffer puts it, and what the text's maximum length leaves
  // of it.
  const auto current = static_cast<int>(
      gtk_entry_buffer_get_length(gtk_text_get_buffer(self->gtkText())));
  const int offset = *position < 0 || *position > current ? current : *position;
  auto inserted = static_cast<int>(g_utf8_strlen(text, length));
  if (const int maxLength = gtk_text_get_max_length(self->gtkText());
      maxLength > 0) {
    inserted = std::min(inserted, maxLength - current);
  }
  if (inserted <= 0) {
    return;
  }
  self->changing_ = true;
  if (self->runs_.empty()) {
    self->runs_.push_back(Run{.length = inserted, .textAttributes = {}});
    return;
  }
  if (offset == 0) {
    self->runs_.front().length += inserted;
    return;
  }
  int end = 0;
  for (auto& run : self->runs_) {
    end += run.length;
    if (offset <= end) {
      run.length += inserted;
      return;
    }
  }
}

void SingleLineTextInputEditor::onDeleteText(
    GtkEditable* /*editable*/,
    int start,
    int end,
    gpointer editor) {
  auto* self = static_cast<SingleLineTextInputEditor*>(editor);
  if (end < 0) {
    end = std::numeric_limits<int>::max();
  }
  if (end > start) {
    self->changing_ = true;
  }
  int runStart = 0;
  for (auto& run : self->runs_) {
    const int runEnd = runStart + run.length;
    run.length -=
        std::max(0, std::min(end, runEnd) - std::max(start, runStart));
    runStart = runEnd;
  }
  std::erase_if(self->runs_, [](const Run& run) { return run.length == 0; });
}

void SingleLineTextInputEditor::onChanged(
    GtkEditable* /*editable*/,
    gpointer editor) {
  auto* self = static_cast<SingleLineTextInputEditor*>(editor);
  self->changing_ = false;
  self->applyAttributes();
  self->delegate_.textInputDidChange();
  if (std::exchange(self->selectionChanged_, false)) {
    self->delegate_.textInputDidChangeSelection();
  }
}

void SingleLineTextInputEditor::onSelectionNotify(
    GObject* /*object*/,
    GParamSpec* /*property*/,
    gpointer editor) {
  auto* self = static_cast<SingleLineTextInputEditor*>(editor);
  if (self->changing_) {
    self->selectionChanged_ = true;
  } else {
    self->delegate_.textInputDidChangeSelection();
  }
}

void SingleLineTextInputEditor::onActivate(GtkText* /*text*/, gpointer editor) {
  static_cast<SingleLineTextInputEditor*>(editor)
      ->delegate_.textInputShouldReturn();
}

} // namespace rngtk
