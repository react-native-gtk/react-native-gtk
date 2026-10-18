#pragma once

#include "ViewWidget.h"

#include <gtk/gtk.h>
#include <react/renderer/components/iostextinput/TextInputShadowNode.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace rngtk {

using namespace facebook::react;

// Drives the GTK editor of a TextInput view: a GtkText for a single line, a
// GtkTextView for several. Applies React Native's props, state and commands,
// and reports edits, selection, focus and key presses back, with the event
// counting protocol of the iOS implementation, whose shadow node this
// platform uses. Main thread only.
class TextInputController {
 public:
  TextInputController(
      RngtkView* view,
      std::shared_ptr<const TextLayoutManager> textLayoutManager);
  ~TextInputController();

  TextInputController(const TextInputController&) = delete;
  TextInputController& operator=(const TextInputController&) = delete;

  void update(const ShadowView& shadowView);

  void runCommand(const std::string& commandName, const folly::dynamic& args);

  // GTK signal handlers.
  void onTextChanged();
  void onSelectionChanged();
  void onFocusEntered();
  void onMapped();
  void onFocusLeft();
  void onActivate();
  bool onKeyPressed(guint keyval, GdkModifierType state);

 private:
  void createEditor(bool multiline);
  void destroyEditor();
  void connect(gpointer instance, const char* signal, GCallback callback);

  void applyProps(const TextInputProps& props);
  void applyState(
      const std::shared_ptr<const TextInputShadowNode::ConcreteState>& state,
      bool isFirstState);
  void applyTextAttributes(const TextAttributes& textAttributes);
  void updatePlaceholder();
  // Where the line of a single-line input goes: its baseline, from the top of
  // the editor.
  Float singleLineBaseline() const;
  void updateState();

  // Sends onSubmitEditing and blurs, as `submitBehavior` says. Returns
  // whether Return submits rather than starting a new line.
  bool submit();
  void focus();
  void blur();

  std::string text() const;
  void setText(const std::string& text);
  // In characters.
  std::pair<int, int> selection() const;
  void setSelection(int start, int end);
  TextAttributes baseTextAttributes() const;
  TextInputEventEmitter::Metrics metrics() const;

  RngtkView* view_;
  std::shared_ptr<const TextLayoutManager> textLayoutManager_;
  // The view's native child; null once GTK destroys it.
  GtkWidget* editor_{nullptr};
  // Objects whose signals call this controller.
  std::vector<gpointer> connectedInstances_;
  // For a multiline editor: styles the whole text, as attributes do in a
  // GtkText.
  GtkTextTag* textTag_{nullptr};
  bool multiline_{false};

  Tag tag_{};
  std::shared_ptr<const TextInputProps> props_;
  std::shared_ptr<const TextInputShadowNode::ConcreteState> state_;
  std::shared_ptr<const TextInputEventEmitter> eventEmitter_;
  LayoutMetrics layoutMetrics_;
  // Counts native edits, so React Native can tell when JavaScript has seen
  // them all and its own text can be applied.
  int64_t mostRecentEventCount_{0};
  // Set while applying text or selection from JavaScript, which must not be
  // reported back.
  bool comingFromJS_{false};
  std::pair<int, int> lastReportedSelection_{-1, -1};
  // autoFocus applies once, when the editor first shows.
  bool didAutoFocus_{false};
};

} // namespace rngtk
