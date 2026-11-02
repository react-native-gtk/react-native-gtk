#include "app/AppDirectories.h"

#include <glib.h>

#include <string>
#include <utility>

namespace rngtk {

namespace {

// Set on the main thread as the application starts, before the React
// instance's thread, which reads it, starts.
std::string& appDirectoryName() {
  static std::string name;
  return name;
}

std::string appDirectory(const char* baseDirectory) {
  gchar* path = g_build_filename(
      baseDirectory, appDirectoryName().c_str(), static_cast<char*>(nullptr));
  // Only the user's, as GLib makes the base directories.
  g_mkdir_with_parents(path, 0700);
  std::string directory = path;
  g_free(path);
  return directory;
}

} // namespace

void setAppDirectoryName(std::string name) {
  appDirectoryName() = std::move(name);
}

std::string appDataDirectory() {
  return appDirectory(g_get_user_data_dir());
}

std::string appCacheDirectory() {
  return appDirectory(g_get_user_cache_dir());
}

} // namespace rngtk
