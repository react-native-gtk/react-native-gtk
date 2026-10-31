#pragma once

#include "components/textinput/TextInputEditor.h"

namespace rngtk {

// A single-line TextInput's editor, a GtkText, as iOS's is a UITextField.
class SingleLineTextInputEditor : public TextInputEditor {
 public:
  explicit SingleLineTextInputEditor(Delegate& delegate);

  bool isMultiline() const override {
    return false;
  }

  std::string text() const override;
  void setText(const std::string& text) override;
  std::pair<int, int> selection() const override;
  void setSelection(int start, int end) override;

  void setEditable(bool editable) override;
  void setInputPurpose(GtkInputPurpose purpose, GtkInputHints hints) override;
  void setSecureTextEntry(bool secureTextEntry) override;
  void setMaxLength(int maxLength) override;
  void setTextAttributes(
      PangoAttrList* attributes,
      facebook::react::TextAlignment alignment) override;

  void focus() override;

 private:
  GtkText* gtkText() const {
    return GTK_TEXT(widget());
  }

  static void onChanged(GtkEditable* editable, gpointer editor);
  static void
  onSelectionNotify(GObject* object, GParamSpec* property, gpointer editor);
  static void onActivate(GtkText* text, gpointer editor);
};

} // namespace rngtk
