#pragma once

#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// What Alert.prompt asks: a dialog with a text field, which GtkAlertDialog
// has no place for.
struct AlertPrompt {
  std::string title;
  std::optional<std::string> message;
  std::string defaultValue;
  // Shows dots for the text.
  bool secure{false};
  std::vector<std::string> buttons;
  // The button Escape and closing the dialog choose, and the one Return does,
  // or -1 for none.
  int cancelButton{-1};
  int defaultButton{-1};
};

// Shows `prompt` over the active window. `onChosen` gets the index of the
// button and the field's text, or -1 if the dialog closed without one. Main
// thread only.
void showAlertPrompt(
    const AlertPrompt& prompt,
    std::function<void(int button, const std::string& text)> onChosen);

} // namespace rngtk
