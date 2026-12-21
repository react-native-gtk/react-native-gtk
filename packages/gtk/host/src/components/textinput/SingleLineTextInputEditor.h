#pragma once

#include "components/textinput/TextInputEditor.h"

#include <optional>
#include <vector>

namespace rngtk {

// A single-line TextInput's editor, a GtkText, as iOS's is a UITextField, on
// its own or inside an entry, which edits through a GtkText. A GtkText's
// attributes keep their places as its text changes, so the editor keeps its
// text's runs of styles itself, as edits change them, and styles its text from
// them after each.
class SingleLineTextInputEditor : public TextInputEditor {
 public:
  // An entry of `entryType`, or a GtkText alone for null.
  SingleLineTextInputEditor(
      const EntryType* entryType,
      Delegate& delegate,
      std::shared_ptr<const facebook::react::TextLayoutManager>
          textLayoutManager);
  ~SingleLineTextInputEditor() override;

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
  void setAttributedString(
      const facebook::react::AttributedString& attributedString) override;
  facebook::react::AttributedString attributedString() const override;
  std::pair<int, int> selection() const override;
  void setSelection(int start, int end) override;

  void setEditable(bool editable) override;
  void setUndoEnabled(bool undoEnabled) override;
  void setInputPurpose(GtkInputPurpose purpose, GtkInputHints hints) override;
  void setSecureTextEntry(bool secureTextEntry) override;
  void setPlaceholder(const std::string& placeholder) override;
  void setMaxLength(int maxLength) override;
  bool takesTextColor() const override {
    return !isEntry();
  }
  void setTextAttributes(
      const facebook::react::TextAttributes& textAttributes,
      PangoAttrList* attributes) override;

  void focus() override;

 private:
  // Characters of one style: a fragment's, or the base text attributes'.
  struct Run {
    int length;
    std::optional<facebook::react::TextAttributes> textAttributes;
  };

  GtkText* gtkText() const {
    return text_;
  }
  // Styles the text as its runs say.
  void applyAttributes();

  static void onInsertText(
      GtkEditable* editable,
      const char* text,
      int length,
      int* position,
      gpointer editor);
  static void
  onDeleteText(GtkEditable* editable, int start, int end, gpointer editor);
  static void onChanged(GtkEditable* editable, gpointer editor);
  static void
  onSelectionNotify(GObject* object, GParamSpec* property, gpointer editor);
  static void onActivate(GtkText* text, gpointer editor);

  const std::optional<EntryType> entryType_;
  GtkText* text_;
  // The base text attributes, and in Pango, without their color.
  facebook::react::TextAttributes textAttributes_;
  PangoAttrList* attributes_{nullptr};
  std::vector<Run> runs_;
  // Whether GtkText is inserting or deleting text, until it says the text
  // has changed. It moves the cursor before then: the editor reports the
  // selection after the change, as the multiline editor does, as JavaScript
  // expects.
  bool changing_{false};
  bool selectionChanged_{false};
};

} // namespace rngtk
