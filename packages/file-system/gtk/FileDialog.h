#pragma once

#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace rngtk::file_system {

// A file dialog to show: what it asks for, its title, its filters, each a
// name and MIME types, "image/*", or globs, "*.md", the directory it starts
// in, as a file:// URI, and, to save, the name it suggests.
struct FileDialog {
  enum class Kind { OpenFiles, OpenDirectories, Save };
  Kind kind{Kind::OpenFiles};
  bool multiple{false};
  std::optional<std::string> title;
  std::vector<std::pair<std::string, std::vector<std::string>>> filters;
  std::optional<std::string> startIn;
  std::optional<std::string> name;
};

// What the user chose: their URIs, or none if they cancelled; or why the
// dialog failed.
struct FileDialogResult {
  std::optional<std::vector<std::string>> uris;
  std::optional<std::string> error;
};

// Shows the dialog over the app's window, with GtkFileDialog, which is the
// desktop's FileChooser portal's in a sandbox, or wherever the desktop has
// one, and GTK's own otherwise. Calls `done` once, on the main thread. Call
// on the main thread.
void showFileDialog(
    const FileDialog& dialog,
    std::function<void(FileDialogResult)> done);

} // namespace rngtk::file_system
