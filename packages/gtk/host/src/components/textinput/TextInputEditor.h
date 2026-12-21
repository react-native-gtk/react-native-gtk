#pragma once

#include "input/KeyboardFocus.h"

#include <gtk/gtk.h>
#include <react/renderer/attributedstring/AttributedString.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <rngtk/Entry.h>

#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace rngtk {

// The GTK editor behind a TextInput, as iOS's RCTBackedTextInputViewProtocol
// is behind its component view: a GtkText for a single line, a GtkTextView
// for several, behind one interface. It reports to its delegate, as iOS's
// editors report to RCTBackedTextInputDelegate. Main thread only.
class TextInputEditor {
 public:
  class Delegate {
   public:
    virtual ~Delegate() = default;
    virtual void textInputDidChange() = 0;
    virtual void textInputDidChangeSelection() = 0;
    virtual void textInputDidBeginEditing() = 0;
    virtual void textInputDidEndEditing() = 0;
    // When the editor first shows, and whenever it shows again.
    virtual void textInputDidAppear() = 0;
    // Before the editor handles the key.
    virtual void textInputDidPressKey(guint keyval, GdkModifierType state) = 0;
    // When Return is pressed, except Shift Return in a multiline editor,
    // which always starts a new line. Returns whether Return submits rather
    // than starting a new line.
    virtual bool textInputShouldReturn() = 0;
  };

  // Creates a GtkTextView for `multiline`, otherwise a GtkText, or an entry of
  // `entryType`, which edits through one. `textLayoutManager` styles its text
  // as it measures it.
  static std::unique_ptr<TextInputEditor> create(
      bool multiline,
      const EntryType* entryType,
      Delegate& delegate,
      std::shared_ptr<const facebook::react::TextLayoutManager>
          textLayoutManager);

  virtual ~TextInputEditor();
  TextInputEditor(const TextInputEditor&) = delete;
  TextInputEditor& operator=(const TextInputEditor&) = delete;

  GtkWidget* widget() const {
    return widget_;
  }

  // What takes the keyboard focus: the widget, or an entry's GtkText, which
  // the entry hands it to.
  virtual GtkWidget* focusWidget() const {
    return widget_;
  }
  // What shows the text, and takes its style: the widget, or a multiline
  // editor's GtkTextView, which scrolls in it.
  virtual GtkWidget* textWidget() const {
    return widget_;
  }
  // What describes it to assistive technologies as a text box: the widget, or
  // the GtkText of an entry that is something else, as an AdwEntryRow is a
  // list's row.
  virtual GtkAccessible* accessibleTextBox() const {
    return GTK_ACCESSIBLE(widget_);
  }

  virtual bool isMultiline() const = 0;
  // Whether an entry holds it, which lays out and draws its line and its
  // placeholder itself.
  virtual bool isEntry() const {
    return false;
  }

  virtual std::string text() const = 0;
  // The text, each of whose fragments, as a nested Text's on iOS and Android,
  // keeps its style. It clears the undo history, which keeps text only, also
  // when only the styles change.
  virtual void setAttributedString(
      const facebook::react::AttributedString& attributedString) = 0;
  // The text in fragments of one style each, as setAttributedString gave
  // them, or as the text typed next to them takes. Text with no style of its
  // own has the base text attributes.
  virtual facebook::react::AttributedString attributedString() const = 0;
  // In characters.
  virtual std::pair<int, int> selection() const = 0;
  // In characters; -1 is the end of the text.
  virtual void setSelection(int start, int end) = 0;

  virtual void setEditable(bool editable) = 0;
  // Whether it keeps an undo history of its own, and undoes and redoes with
  // GTK's keys. Without one, those keys reach the window's shortcuts.
  virtual void setUndoEnabled(bool undoEnabled) = 0;

  // Single-line editors only, as on iOS and Android.
  virtual void setSecureTextEntry(bool secureTextEntry) {}
  // For an entry to draw.
  virtual void setPlaceholder(const std::string& placeholder) {}
  // In characters; 0 is no limit. Single-line editors only, for now.
  virtual void setMaxLength(int maxLength) {}
  // What the text is, for input methods and on-screen keyboards.
  virtual void setInputPurpose(
      GtkInputPurpose purpose,
      GtkInputHints hints) = 0;
  // Whether its text takes the text input's color, rather than the theme's.
  virtual bool takesTextColor() const {
    return true;
  }
  // The base text attributes, which style text with no style of its own, and
  // which `attributes` gives in Pango, without the text's color, which the
  // widget takes. Takes no ownership of `attributes`.
  virtual void setTextAttributes(
      const facebook::react::TextAttributes& textAttributes,
      PangoAttrList* attributes) = 0;

  // Unlike gtk_widget_grab_focus, keeps the selection.
  virtual void focus() = 0;

 protected:
  // Takes a reference to `widget`.
  TextInputEditor(
      GtkWidget* widget,
      Delegate& delegate,
      std::shared_ptr<const facebook::react::TextLayoutManager>
          textLayoutManager);

  // A fragment's text attributes in Pango, without its color where it is the
  // base text attributes', which the widget gives text. Returns a new
  // reference.
  PangoAttrList* createFragmentAttributes(
      const facebook::react::TextAttributes& fragment,
      const facebook::react::TextAttributes& base) const;

  // Connects `callback` to `signal` of `instance`, which lives as long as the
  // editor, with the editor as its data, until the editor goes.
  void connect(gpointer instance, const char* signal, GCallback callback);

  // Handles Return, unless the editor's own handling does. Returns whether
  // it consumes the key.
  virtual bool handleReturn(GdkModifierType state) {
    return false;
  }

  Delegate& delegate_;

 private:
  static void onMap(GtkWidget* widget, gpointer editor);
  static gboolean onKeyPressed(
      GtkEventControllerKey* key,
      guint keyval,
      guint keycode,
      GdkModifierType state,
      gpointer editor);

  std::shared_ptr<const facebook::react::TextLayoutManager> textLayoutManager_;
  GtkWidget* widget_;
  std::vector<gpointer> connectedInstances_;
  // Begins and ends editing as the focus enters the editor and leaves it.
  std::unique_ptr<KeyboardFocusWatch> focusWatch_;
};

bool isReturnKey(guint keyval);

} // namespace rngtk
