#pragma once

#include "components/textinput/TextInputEditor.h"

#include <react/renderer/graphics/Size.h>

namespace rngtk {

// The natural size of the entry, out of any window, which is every such
// entry's. Call on the main thread.
facebook::react::Size entryNaturalSize(EntryKind entryKind);

// A single-line TextInput's editor, a GtkText, as iOS's is a UITextField, on
// its own or inside one of GTK's entries, which all edit through a GtkText.
class SingleLineTextInputEditor : public TextInputEditor {
 public:
  SingleLineTextInputEditor(EntryKind entryKind, Delegate& delegate);

  GtkWidget* focusWidget() const override {
    return GTK_WIDGET(gtkText());
  }

  bool isMultiline() const override {
    return false;
  }
  bool isEntry() const override {
    return entryKind_ != EntryKind::None;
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

  const EntryKind entryKind_;
  GtkText* text_;
};

} // namespace rngtk
