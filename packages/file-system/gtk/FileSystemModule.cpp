#include "FileSystemModule.h"

#include <gio/gio.h>
#include <rngtk/AppDirectories.h>

#include <string>
#include <utility>

namespace rngtk::file_system {

using namespace facebook;
using namespace facebook::react;

namespace {

// A directory's file:// URI, which ends in a slash, as expo-file-system's do.
std::string directoryUri(const std::string& path) {
  gchar* uri = g_filename_to_uri(path.c_str(), nullptr, nullptr);
  std::string result = uri != nullptr ? uri : "";
  g_free(uri);
  return result + "/";
}

// The file a file:// URI names, or throws for another URI.
GFile* fileFor(jsi::Runtime& rt, const std::string& uri) {
  gchar* scheme = g_uri_parse_scheme(uri.c_str());
  const bool isFile = scheme != nullptr && g_str_equal(scheme, "file");
  g_free(scheme);
  if (!isFile) {
    throw jsi::JSError(rt, "Not a file:// URI: " + uri);
  }
  return g_file_new_for_uri(uri.c_str());
}

} // namespace

FileSystemModule::FileSystemModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeFileSystemCxxSpec(std::move(jsInvoker)) {}

FileSystemDirectories FileSystemModule::getConstants(jsi::Runtime& /*rt*/) {
  return FileSystemDirectories{
      .documentDirectory = directoryUri(appDataDirectory()),
      .cacheDirectory = directoryUri(appCacheDirectory())};
}

bool FileSystemModule::directoryExists(
    jsi::Runtime& rt,
    const std::string& uri) {
  GFile* file = fileFor(rt, uri);
  const bool exists =
      g_file_query_file_type(file, G_FILE_QUERY_INFO_NONE, nullptr) ==
      G_FILE_TYPE_DIRECTORY;
  g_object_unref(file);
  return exists;
}

void FileSystemModule::createDirectory(
    jsi::Runtime& rt,
    const std::string& uri,
    bool intermediates) {
  GFile* file = fileFor(rt, uri);
  GError* error = nullptr;
  // Either fails with G_IO_ERROR_EXISTS if anything is already there.
  const bool made = intermediates
      ? g_file_make_directory_with_parents(file, nullptr, &error)
      : g_file_make_directory(file, nullptr, &error);
  g_object_unref(file);
  if (!made) {
    // Such as "Error creating directory <path>: File exists".
    std::string message = error->message;
    g_error_free(error);
    throw jsi::JSError(rt, message);
  }
}

} // namespace rngtk::file_system
