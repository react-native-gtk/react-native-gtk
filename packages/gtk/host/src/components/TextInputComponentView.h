#pragma once

#include "app/DesktopSettings.h"
#include "components/textinput/TextInputEditor.h"

#include <gtk/gtk.h>
#include <react/renderer/components/iostextinput/TextInputShadowNode.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>
#include <rngtk/ComponentView.h>
#include <rngtk/Entry.h>
#include <rngtk/SizedByGtk.h>

#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace rngtk {

// Shows a TextInput, with an editor for a single line or several, as iOS's
// RCTTextInputComponentView does. Applies React Native's props, state and
// commands, and reports edits, selection, focus and key presses back, with
// the event counting protocol of the iOS implementation, whose shadow node
// this platform uses. Main thread only.
class TextInputComponentView : public ComponentView,
                               public TextInputEditor::Delegate,
                               public DesktopSettings::Observer {
 public:
  TextInputComponentView(
      RngtkView* view,
      std::shared_ptr<const facebook::react::TextLayoutManager>
          textLayoutManager,
      std::shared_ptr<const DesktopSettings> desktopSettings,
      std::optional<EntryType> entryType = std::nullopt);
  ~TextInputComponentView() override;

  void handleCommand(const std::string& commandName, const folly::dynamic& args)
      override;

  // The editor, which describes its role and its text.
  GtkAccessible* accessibilityElement() const override;
  void themeColorsChanged() override;
  // Styles its text again with other fonts.
  void desktopSettingsChanged(const DesktopSettings& settings) override;

  void textInputDidChange() override;
  void textInputDidChangeSelection() override;
  void textInputDidBeginEditing() override;
  void textInputDidEndEditing() override;
  void textInputDidAppear() override;
  void textInputDidPressKey(guint keyval, GdkModifierType state) override;
  bool textInputShouldReturn() override;

 protected:
  void updateProps(
      const facebook::react::Props::Shared& props,
      const facebook::react::Props::Shared& oldProps) override;
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  // Applies the state's text, the text attributes and the placeholder, which
  // depend on the props, the state and the layout together, then sends
  // onContentSizeChange if the layout changed the content's size, as iOS
  // does.
  void finalizeUpdates(UpdateMask updateMask) override;
  // Draws the placeholder while the input is empty.
  void snapshotContent(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox)
      override;

 private:
  void setEditor(std::unique_ptr<TextInputEditor> editor);

  // Applies the state's text to the editor, unless JavaScript has not seen
  // every native edit yet.
  void applyState(bool isFirstState);
  void applyTextAttributes(
      const facebook::react::TextAttributes& textAttributes);
  // Styles the text, and the placeholder, again, as what they take changed.
  void reapplyTextAttributes();
  void updatePlaceholder();
  // Where the line of a single-line input goes: its baseline, from the top of
  // the editor.
  facebook::react::Float singleLineBaseline() const;
  // Puts the editor's text in the state, as an edit does.
  void updateStateFromEditor();

  // Sends onSubmitEditing and blurs, as `submitBehavior` says. Returns
  // whether Return submits rather than starting a new line.
  bool submit();
  void focus();
  void blur();

  std::string text() const;
  // In the base style, as iOS's defaultTextAttributes.
  void setText(const std::string& text);
  // Keeps the selection, as far as the new text allows.
  void setAttributedString(
      const facebook::react::AttributedString& attributedString);
  // In characters.
  std::pair<int, int> selection() const;
  void setSelection(int start, int end);
  facebook::react::TextAttributes baseTextAttributes() const;
  // The size of what the editor shows, its padding included, as iOS's
  // contentSize: its text, or its placeholder while it has none, measured as
  // the shadow node measures them. A multiline input's is as wide as the
  // input, as its text wraps there; a single line's, as wide as its text.
  facebook::react::Size contentSize() const;
  facebook::react::TextInputEventEmitter::Metrics metrics() const;
  // Null until the view has props.
  const facebook::react::TextInputProps* textInputProps() const;
  // Calls `visitor` with the state, as a TextInput's or an entry's
  // ConcreteState, whose data has the same fields.
  template <typename Visitor>
  auto visitState(Visitor&& visitor) const;

  std::shared_ptr<const facebook::react::TextLayoutManager> textLayoutManager_;
  // For the scale, and the font scale, as its surface lays it out with.
  std::shared_ptr<const DesktopSettings> desktopSettings_;
  // The entry its editor is in, which is the component's. An entry has one
  // line.
  const std::optional<EntryType> entryType_;
  // The view's native child, or the container's child.
  std::unique_ptr<TextInputEditor> editor_;

  // A TextInput's (TextInputShadowNode::ConcreteState), or an entry's
  // (EntryState), which has its data's fields: visitState gives it as such.
  facebook::react::State::Shared state_;
  // The state whose text the editor was last given, or null for a new editor.
  facebook::react::State::Shared appliedState_;
  // For an entry, whose size GTK decides.
  std::optional<SizedByGtk> sizedByGtk_;
  // The placeholder, laid out, or null while none shows, and where its top
  // left corner goes, and whether it takes the theme's text color, at the
  // theme's placeholder opacity, having no color of its own.
  facebook::react::PangoLayoutPtr placeholderLayout_;
  graphene_point_t placeholderOrigin_{};
  bool placeholderTakesThemeColor_{false};
  // What the editor's text was last styled with, and the fonts' revision.
  std::optional<facebook::react::TextAttributes> appliedTextAttributes_;
  uint64_t fontsRevision_;
  // What onContentSizeChange sent last.
  facebook::react::Size previousContentSize_{};
  // Counts native edits, so React Native can tell when JavaScript has seen
  // them all and its own text can be applied.
  int64_t mostRecentEventCount_{0};
  // Set while applying text or selection from JavaScript, which must not be
  // reported back.
  bool comingFromJS_{false};
  std::pair<int, int> lastReportedSelection_{-1, -1};
  // What styles the editor's widget, which has one style at a time.
  std::string caretAndSelectionStyle_;
  std::string textColorStyle_;
  // autoFocus applies once, when the editor first shows.
  bool didAutoFocus_{false};
};

} // namespace rngtk
