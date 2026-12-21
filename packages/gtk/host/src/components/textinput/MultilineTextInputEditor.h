#pragma once

#include "components/textinput/TextInputEditor.h"

#include <optional>
#include <vector>

namespace rngtk {

// A multiline TextInput's editor, a GtkTextView, as iOS's is a UITextView,
// which scrolls in a GtkScrolledWindow, as a UITextView is a UIScrollView: a
// GtkTextView is never smaller than its minimum height, its whole text's.
// GtkTextView has no attribute list, so tags style its text, one each
// character: the base text attributes' tag, or a fragment's, which keeps its
// text attributes, as iOS keeps them in its attributed string.
class MultilineTextInputEditor : public TextInputEditor {
 public:
  MultilineTextInputEditor(
      Delegate& delegate,
      std::shared_ptr<const facebook::react::TextLayoutManager>
          textLayoutManager);

  bool isMultiline() const override {
    return true;
  }
  GtkWidget* focusWidget() const override {
    return GTK_WIDGET(textView_);
  }
  GtkWidget* textWidget() const override {
    return GTK_WIDGET(textView_);
  }
  GtkAccessible* accessibleTextBox() const override {
    return GTK_ACCESSIBLE(textView_);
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
  void setTextAttributes(
      const facebook::react::TextAttributes& textAttributes,
      PangoAttrList* attributes) override;

  void focus() override;

 protected:
  bool handleReturn(GdkModifierType state) override;

 private:
  // A fragment's style. The tag is owned by the buffer's tag table.
  struct FragmentTag {
    facebook::react::TextAttributes textAttributes;
    GtkTextTag* tag;
  };
  // Text being inserted, in characters, and the fragment tag it takes, or
  // null for the base tag.
  struct Insertion {
    int offset;
    int length;
    GtkTextTag* tag;
  };

  GtkTextBuffer* buffer() const {
    return gtk_text_view_get_buffer(textView_);
  }
  // The tag of `textAttributes`, made if there is none yet.
  GtkTextTag* fragmentTag(
      const facebook::react::TextAttributes& textAttributes);
  void styleFragmentTag(const FragmentTag& fragmentTag);
  // The fragment tag of the character at `iter`, or null for text with the
  // base tag.
  const FragmentTag* fragmentTagAt(const GtkTextIter& iter) const;
  // Styles the text from `start` to `end` with `tag` alone, or the base tag
  // for null.
  void setFragmentTag(
      const GtkTextIter& start,
      const GtkTextIter& end,
      GtkTextTag* tag);

  static void onInsertText(
      GtkTextBuffer* buffer,
      GtkTextIter* location,
      const char* text,
      int length,
      gpointer editor);
  static void onApplyTag(
      GtkTextBuffer* buffer,
      GtkTextTag* tag,
      const GtkTextIter* start,
      const GtkTextIter* end,
      gpointer editor);
  static void onChanged(GtkTextBuffer* buffer, gpointer editor);
  static void
  onSelectionNotify(GObject* object, GParamSpec* property, gpointer editor);
  static void onMarkSet(
      GtkTextBuffer* buffer,
      GtkTextIter* location,
      GtkTextMark* mark,
      gpointer editor);

  // Owned by the scrolled window, the editor's widget.
  GtkTextView* textView_;
  // The base text attributes, and their tag, owned by the buffer's tag table.
  facebook::react::TextAttributes textAttributes_;
  GtkTextTag* textTag_;
  // The fragments' styles.
  std::vector<FragmentTag> fragmentTags_;
  // Text being inserted, until the buffer says it changed.
  std::optional<Insertion> insertion_;
  // Set while the editor styles its text.
  bool applyingTag_{false};
};

} // namespace rngtk
