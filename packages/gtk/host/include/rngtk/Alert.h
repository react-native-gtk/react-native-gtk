#pragma once

#include <gtk/gtk.h>

#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// What Alert.alert and Alert.prompt ask to show, which a package can show
// with a dialog of its own (ApplicationConfig::showAlert).
struct Alert {
  std::string title;
  std::optional<std::string> message;
  // Their labels, in order, at least one.
  std::vector<std::string> buttons;
  // The index of the button Escape and closing the dialog choose, of the one
  // Return does, and of the one that destroys something, or -1 for none.
  int cancelButton{-1};
  int defaultButton{-1};
  int destructiveButton{-1};

  // Alert.prompt's text field.
  struct TextField {
    std::string defaultValue;
    // Shows dots for the text.
    bool secure{false};
  };
  std::optional<TextField> textField;
};

// Reports the index of the button chosen, or -1 when the dialog closed
// without one, and the text field's text, empty without one. Called once, on
// the main thread.
using AlertChosen = std::function<void(int button, const std::string& text)>;

// Shows `alert` over `parent`, which is null before the app has a window.
// Runs on the main thread.
using ShowAlert = std::function<
    void(GtkWindow* parent, const Alert& alert, AlertChosen onChosen)>;

} // namespace rngtk
