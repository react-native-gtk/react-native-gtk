#pragma once

#include "components/textinput/TextInputEditor.h"

namespace rngtk {

// A multiline TextInput's editor, a GtkTextView, as iOS's is a UITextView.
// GtkTextView has no attribute list, so one tag styles the whole text.
class MultilineTextInputEditor : public TextInputEditor {
 public:
  explicit MultilineTextInputEditor(Delegate& delegate);

  bool isMultiline() const override {
    return true;
  }

  std::string text() const override;
  void setText(const std::string& text) override;
  std::pair<int, int> selection() const override;
  void setSelection(int start, int end) override;

  void setEditable(bool editable) override;
  void setInputPurpose(GtkInputPurpose purpose, GtkInputHints hints) override;
  void setTextAttributes(
      PangoAttrList* attributes,
      facebook::react::TextAlignment alignment) override;

  void focus() override;

 protected:
  bool handleReturn(GdkModifierType state) override;

 private:
  GtkTextView* textView() const {
    return GTK_TEXT_VIEW(widget());
  }
  GtkTextBuffer* buffer() const {
    return gtk_text_view_get_buffer(textView());
  }
  void applyTextTag();

  static void onChanged(GtkTextBuffer* buffer, gpointer editor);
  static void
  onSelectionNotify(GObject* object, GParamSpec* property, gpointer editor);
  static void onMarkSet(
      GtkTextBuffer* buffer,
      GtkTextIter* location,
      GtkTextMark* mark,
      gpointer editor);

  // Owned by the buffer's tag table.
  GtkTextTag* textTag_;
};

} // namespace rngtk
