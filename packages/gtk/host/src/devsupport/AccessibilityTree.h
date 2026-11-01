#pragma once

#include <gio/gio.h>

#include <functional>
#include <string>
#include <vector>

namespace rngtk {

// Reads the app's accessibility as assistive technologies such as Orca read
// it, over AT-SPI: the tree of its windows, and what it announces. A
// development aid (RNGTK_ACCESSIBILITY_TREE), for development builds only.
// Main thread only.
class AccessibilityTree {
 public:
  // Connects to the accessibility bus, and records the announcements from
  // then on.
  AccessibilityTree();
  ~AccessibilityTree();

  AccessibilityTree(const AccessibilityTree&) = delete;
  AccessibilityTree& operator=(const AccessibilityTree&) = delete;

  // Writes the tree to `path`, one line for each object, indented below its
  // parent, with its role, name, description, states, text, value, actions
  // and labels, then the announcements, then `pointerCursor`, the name of the
  // cursor under the pointer, or empty for the default. Reads from a thread of
  // its own, as GTK answers on the main thread, then calls `done` on the main
  // thread.
  void
  save(std::string path, std::string pointerCursor, std::function<void()> done);

 private:
  static void onAnnouncement(
      GDBusConnection* connection,
      const char* sender,
      const char* path,
      const char* interface,
      const char* signal,
      GVariant* parameters,
      gpointer self);

  // Null without a bus, which is reported.
  GDBusConnection* connection_{nullptr};
  guint subscription_{0};
  std::vector<std::string> announcements_;
};

} // namespace rngtk
