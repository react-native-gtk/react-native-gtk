#pragma once

#include "app/DesktopSettings.h"
#include "input/KeyboardFocus.h"

#include <rngtk/ComponentView.h>

#include <react/renderer/components/text/ParagraphShadowNode.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// Draws a Text component's paragraph, laid out with the text layout manager
// that measured it, so it is drawn exactly as it was measured. With the
// selectable prop, its text selects as a selectable GtkLabel's does. It also
// gives assistive technologies its text, by character, word or line, and its
// links: the nested Texts with the link role, which Text gives those that can
// be pressed.
class ParagraphComponentView : public ComponentView,
                               public DesktopSettings::Observer {
 public:
  ParagraphComponentView(
      RngtkView* view,
      const std::shared_ptr<const DesktopSettings>& desktopSettings);
  ~ParagraphComponentView() override;

  // A nested Text's, under the point, as iOS's RCTParagraphComponentView
  // finds it, so it gets its own presses; otherwise the paragraph's.
  facebook::react::SharedTouchEventEmitter touchEventEmitterAtPoint(
      facebook::react::Point point) const override;
  // The link the keyboard is on, otherwise the paragraph's.
  facebook::react::EventEmitter::Shared activationEventEmitter() const override;
  // While its text can be selected, it is a link, or it has links to reach.
  bool takesKeyboardFocus() const override;
  // Lays its text out again with other fonts.
  void desktopSettingsChanged(const DesktopSettings& settings) override;

  // A label, named by its text, as GTK's labels are.
  GtkAccessibleRole accessibleRole() const override;
  std::string accessibilityText() const override;

  // What RngtkParagraphView passes on. Offsets are in characters, as
  // assistive technologies count them.
  std::string textBetween(unsigned start, unsigned end) const;
  std::string textAt(
      unsigned offset,
      GtkAccessibleTextGranularity granularity,
      unsigned* start,
      unsigned* end) const;
  unsigned caretPosition() const;
  bool selection(GtkAccessibleTextRange* range) const;
  // Fails unless the text can be selected.
  bool setSelection(unsigned start, unsigned end);
  bool extents(unsigned start, unsigned end, graphene_rect_t* extents) const;
  bool offsetAt(const graphene_point_t& point, unsigned* offset) const;

  unsigned linkCount() const;
  GtkAccessibleHyperlink* link(unsigned index);
  // G_MAXUINT for none.
  unsigned linkAt(unsigned offset) const;

  enum class CursorStep { Character, Word, LineEnd, TextEnd };
  // False, leaving the key to others, unless the text can be selected.
  bool moveCursor(CursorStep step, int count, bool extend);
  void copySelection();
  void selectAll();
  // At `point`, or under the selection's end without one.
  void showMenu(std::optional<graphene_point_t> point);

  // The view took the keyboard focus, unless a press gave it.
  void focusGrabbed();
  // Tab or Shift+Tab brought the keyboard focus into the view.
  void focusEntered(GtkDirectionType direction);
  // Tab or Shift+Tab, while the view has the focus: moves it to another link,
  // or returns false to leave.
  bool moveFocus(GtkDirectionType direction);
  // GTK's focus flags changed, as the focus or the window's activity does:
  // the selection shows how, as in a GtkLabel.
  void focusChanged();

  // The pointer moved to a point in the view, or left it.
  void pointerMoved(double x, double y);
  void pointerLeft();

  // The gestures' handlers.
  void pressed(GtkGestureClick* gesture, int pressCount, double x, double y);
  void dragBegan(GtkGestureDrag* gesture, double x, double y);
  void dragMoved(GtkGestureDrag* gesture, double offsetX, double offsetY);

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  // Lays the text out again when its state or the paragraph's layout changed.
  void finalizeUpdates(UpdateMask updateMask) override;
  void themeColorsChanged() override {
    finalizeUpdates(kUpdateMaskState);
  }
  void snapshotContent(GtkSnapshot* snapshot, const GskRoundedRect& paddingBox)
      override;

 private:
  struct Link {
    // In bytes of the layout's text.
    int start;
    int end;
    facebook::react::EventEmitter::Shared eventEmitter;
    // Made when assistive technologies first ask.
    GtkAccessibleHyperlink* accessible{nullptr};
  };

  // The layout's text, or none yet.
  const char* text() const;
  int textLength() const;
  int indexOfOffset(unsigned offset) const;
  unsigned offsetOfIndex(int index) const;
  // The index of the text nearest to a point in the view.
  int indexAtPoint(double x, double y) const;
  int moveByWord(int index, int count) const;
  // The word around `index`, in bytes.
  std::pair<int, int> wordAround(int index) const;

  void updateSelectable(bool selectable);
  void updateLinks();
  // Follows the pointer over the links, while there are any.
  void updateLinkTracking();
  // The cursor, unless the cursor prop sets one.
  void updateCursor();
  // Selects from `anchor` to `end`, in bytes, which is a caret where they are
  // the same.
  void select(int anchor, int end);
  void selectWord();
  void setFocusedLink(std::optional<size_t> link);
  void clearLinks();

  void snapshotSelection(GtkSnapshot* snapshot);
  void snapshotCaret(GtkSnapshot* snapshot, const GdkRGBA& color);
  void snapshotFocusedLink(GtkSnapshot* snapshot);

  std::shared_ptr<const facebook::react::ParagraphShadowNode::ConcreteState>
      state_;
  // The text, laid out, and where its top left corner goes.
  facebook::react::PangoLayoutPtr layout_;
  // The fonts' revision it was laid out with.
  uint64_t fontsRevision_;
  graphene_point_t origin_{};
  std::optional<graphene_rect_t> clip_;
  // The text's shadow: the first its fragments set, for the whole paragraph.
  std::optional<GskShadow> shadow_;

  std::vector<Link> links_;
  // The link Tab reached, which Enter activates.
  std::optional<size_t> focusedLink_;
  // Forgets focusedLink_ as the view loses the focus, not as its window
  // becomes inactive.
  std::unique_ptr<KeyboardFocusWatch> focusWatch_;
  // Whether all of the paragraph is a link.
  bool isLinkItself_{false};
  bool isPointerOverLink_{false};
  // Owned by the view. Null without links.
  GtkEventController* linkMotion_{nullptr};

  bool selectable_{false};
  // The ends of the selection, in bytes, the same for a caret.
  int selectionAnchor_{0};
  int selectionEnd_{0};
  // The press was a double or triple click, which selected what stays.
  bool pressSelected_{false};
  // A double click's drag selects by words.
  bool selectsWords_{false};
  // A press is giving the view the focus, which selects nothing.
  bool isPressFocusing_{false};
  // Owned by the view. Null unless the text can be selected.
  GtkGesture* clickGesture_{nullptr};
  GtkGesture* dragGesture_{nullptr};
  // Draws the selection with the theme's style for it. Made when the text can
  // be selected, as the view's native child.
  GtkWidget* selectionWidget_{nullptr};
  GtkWidget* menu_{nullptr};
};

} // namespace rngtk
