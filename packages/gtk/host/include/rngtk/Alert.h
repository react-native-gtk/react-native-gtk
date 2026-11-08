#pragma once

#include <gtk/gtk.h>

#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// What Alert.alert asks to show, which a package can show with a dialog of
// its own (ApplicationConfig::showAlert).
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
};

// Reports the index of the button chosen, or -1 when the dialog closed
// without one. Called once, on the main thread.
using AlertChosen = std::function<void(int button)>;

// Shows `alert` over `parent`, which is null before the app has a window.
// Runs on the main thread.
using ShowAlert = std::function<
    void(GtkWindow* parent, const Alert& alert, AlertChosen onChosen)>;

} // namespace rngtk
