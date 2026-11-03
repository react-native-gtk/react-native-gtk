#pragma once

#include "components/textinput/TextInputEditor.h"

#include <optional>

namespace rngtk {

// A single-line TextInput's editor, a GtkText, as iOS's is a UITextField, on
// its own or inside an entry, which edits through a GtkText.
class SingleLineTextInputEditor : public TextInputEditor {
 public:
  // An entry of `entryType`, or a GtkText alone for null.
  SingleLineTextInputEditor(const EntryType* entryType, Delegate& delegate);

  GtkWidget* focusWidget() const override {
    return GTK_WIDGET(gtkText());
  }
  GtkAccessible* accessibleTextBox() const override;

  bool isMultiline() const override {
    return false;
  }
  bool isEntry() const override {
    return entryType_.has_value();
  }

  std::string text() const override;
  void setText(const std::string& text) override;
  std::pair<int, int> selection() const override;
  void setSelection(int start, int end) override;

  void setEditable(bool editable) override;
  void setInputPurpose(GtkInputPurpose purpose, GtkInputHints hints) override;
  void setSecureTextEntry(bool secureTextEntry) override;
  void setPlaceholder(const std::string& placeholder) override;
  void setMaxLength(int maxLength) override;
  bool takesTextColor() const override {
    return !isEntry();
  }
  void setTextAttributes(
      PangoAttrList* attributes,
      facebook::react::TextAlignment alignment) override;

  void focus() override;

 private:
  GtkText* gtkText() const {
    return text_;
  }

  static void onChanged(GtkEditable* editable, gpointer editor);
  static void
  onSelectionNotify(GObject* object, GParamSpec* property, gpointer editor);
  static void onActivate(GtkText* text, gpointer editor);

  const std::optional<EntryType> entryType_;
  GtkText* text_;
};

} // namespace rngtk
