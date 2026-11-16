#include "FileSystemModule.h"

#include "FileDialog.h"

#include <gio/gio.h>
#include <rngtk/AppDirectories.h>
#include <rngtk/MainThread.h>

#include <algorithm>
#include <functional>
#include <string>
#include <utility>

namespace rngtk::file_system {

using namespace facebook;
using namespace facebook::react;

namespace {

// A directory's file:// URI, which ends in a slash.
std::string directoryUri(const std::string& path) {
  gchar* uri = g_filename_to_uri(path.c_str(), nullptr, nullptr);
  std::string result = uri != nullptr ? uri : "";
  g_free(uri);
  return result + "/";
}

// Throws for a URI that is not a file:// URI.
void requireFileUri(jsi::Runtime& rt, const std::string& uri) {
  gchar* scheme = g_uri_parse_scheme(uri.c_str());
  const bool isFile = scheme != nullptr && g_str_equal(scheme, "file");
  g_free(scheme);
  if (!isFile) {
    throw jsi::JSError(rt, "Not a file:// URI: " + uri);
  }
}

// The file a file:// URI names, or throws for another URI.
GFile* fileFor(jsi::Runtime& rt, const std::string& uri) {
  requireFileUri(rt, uri);
  return g_file_new_for_uri(uri.c_str());
}

// Throws the error as JavaScript's, with GIO's message, such as "Error
// removing file <path>: No such file or directory".
[[noreturn]] void throwError(jsi::Runtime& rt, GError* error) {
  std::string message = error->message;
  g_error_free(error);
  throw jsi::JSError(rt, message);
}

// Runs work on one of GIO's worker threads, which settles the promise, as it
// blocks there.
void runInThread(std::function<void()> work) {
  GTask* task = g_task_new(nullptr, nullptr, nullptr, nullptr);
  g_task_set_task_data(
      task, new std::function<void()>(std::move(work)), [](gpointer work) {
        delete static_cast<std::function<void()>*>(work);
      });
  g_task_run_in_thread(
      task,
      [](GTask* task,
         gpointer /*source*/,
         gpointer work,
         GCancellable* /*cancellable*/) {
        (*static_cast<std::function<void()>*>(work))();
        g_task_return_boolean(task, TRUE);
      });
  g_object_unref(task);
}

// Rejects the promise with the error.
template <typename... T>
void reject(AsyncPromise<T...>& promise, GError* error) {
  promise.reject(Error(error->message));
  g_error_free(error);
}

// What a file has, which g_file_load_contents read, owned until JavaScript's
// ArrayBuffer is collected.
class LoadedBuffer : public jsi::MutableBuffer {
 public:
  LoadedBuffer(gchar* contents, gsize length)
      : contents_(contents), length_(length) {}
  ~LoadedBuffer() override {
    g_free(contents_);
  }

  size_t size() const override {
    return length_;
  }
  uint8_t* data() override {
    return reinterpret_cast<uint8_t*>(contents_);
  }

 private:
  gchar* contents_;
  gsize length_;
};

// Writes what the file has to it, in place of what it had, through a file
// next to it that replaces it, or at its end with append.
bool writeFile(
    GFile* file,
    const std::string& contents,
    bool append,
    GError** error) {
  if (!append) {
    return g_file_replace_contents(
        file,
        contents.data(),
        contents.size(),
        nullptr,
        FALSE,
        G_FILE_CREATE_NONE,
        nullptr,
        nullptr,
        error);
  }
  GFileOutputStream* stream =
      g_file_append_to(file, G_FILE_CREATE_NONE, nullptr, error);
  if (stream == nullptr) {
    return false;
  }
  const bool written = g_output_stream_write_all(
                           G_OUTPUT_STREAM(stream),
                           contents.data(),
                           contents.size(),
                           nullptr,
                           nullptr,
                           error) &&
      g_output_stream_close(G_OUTPUT_STREAM(stream), nullptr, error);
  g_object_unref(stream);
  return written;
}

// Deletes the file, or the directory after what it has, never following
// symbolic links.
bool removeFile(GFile* file, GError** error) {
  if (g_file_query_file_type(
          file, G_FILE_QUERY_INFO_NOFOLLOW_SYMLINKS, nullptr) ==
      G_FILE_TYPE_DIRECTORY) {
    GFileEnumerator* children = g_file_enumerate_children(
        file,
        G_FILE_ATTRIBUTE_STANDARD_NAME,
        G_FILE_QUERY_INFO_NOFOLLOW_SYMLINKS,
        nullptr,
        error);
    if (children == nullptr) {
      return false;
    }
    bool removed = true;
    while (removed) {
      GFile* child = nullptr;
      if (!g_file_enumerator_iterate(
              children, nullptr, &child, nullptr, error)) {
        removed = false;
      } else if (child == nullptr) {
        break;
      } else {
        removed = removeFile(child, error);
      }
    }
    g_object_unref(children);
    if (!removed) {
      return false;
    }
  }
  return g_file_delete(file, nullptr, error);
}

// The dialog the options describe, which asks for `kind`.
FileDialog dialogOf(
    jsi::Runtime& rt,
    FileDialog::Kind kind,
    FileSystemDialogOptions options) {
  FileDialog dialog{.kind = kind, .title = std::move(options.title)};
  for (auto& filter :
       options.filters.value_or(std::vector<FileSystemFileFilter>{})) {
    dialog.filters.emplace_back(
        std::move(filter.name), std::move(filter.types));
  }
  if (options.startIn.has_value()) {
    requireFileUri(rt, *options.startIn);
    dialog.startIn = std::move(options.startIn);
  }
  return dialog;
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

bool FileSystemModule::fileExists(jsi::Runtime& rt, const std::string& uri) {
  GFile* file = fileFor(rt, uri);
  const GFileType type =
      g_file_query_file_type(file, G_FILE_QUERY_INFO_NONE, nullptr);
  g_object_unref(file);
  return type != G_FILE_TYPE_UNKNOWN && type != G_FILE_TYPE_DIRECTORY;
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
    throwError(rt, error);
  }
}

std::optional<FileSystemFileInfo> FileSystemModule::info(
    jsi::Runtime& rt,
    const std::string& uri) {
  GFile* file = fileFor(rt, uri);
  GError* error = nullptr;
  GFileInfo* info = g_file_query_info(
      file,
      G_FILE_ATTRIBUTE_STANDARD_TYPE "," G_FILE_ATTRIBUTE_STANDARD_SIZE
                                     "," G_FILE_ATTRIBUTE_TIME_MODIFIED
                                     "," G_FILE_ATTRIBUTE_TIME_MODIFIED_USEC,
      G_FILE_QUERY_INFO_NONE,
      nullptr,
      &error);
  gchar* name = g_file_get_basename(file);
  g_object_unref(file);
  if (info == nullptr) {
    g_free(name);
    if (g_error_matches(error, G_IO_ERROR, G_IO_ERROR_NOT_FOUND)) {
      g_error_free(error);
      return std::nullopt;
    }
    throwError(rt, error);
  }
  std::optional<FileSystemFileInfo> result;
  if (g_file_info_get_file_type(info) != G_FILE_TYPE_DIRECTORY) {
    // From its name only, as reading it to guess would be slow.
    gchar* contentType = g_content_type_guess(name, nullptr, 0, nullptr);
    gchar* mimeType = g_content_type_get_mime_type(contentType);
    GDateTime* modified = g_file_info_get_modification_date_time(info);
    result = FileSystemFileInfo{
        .size = static_cast<double>(g_file_info_get_size(info)),
        .type = mimeType != nullptr ? mimeType : "application/octet-stream",
        .modified = modified != nullptr
            ? static_cast<double>(g_date_time_to_unix_usec(modified)) / 1000
            : 0};
    if (modified != nullptr) {
      g_date_time_unref(modified);
    }
    g_free(mimeType);
    g_free(contentType);
  }
  g_free(name);
  g_object_unref(info);
  return result;
}

std::vector<FileSystemEntry> FileSystemModule::list(
    jsi::Runtime& rt,
    const std::string& uri) {
  GFile* directory = fileFor(rt, uri);
  GError* error = nullptr;
  GFileEnumerator* children = g_file_enumerate_children(
      directory,
      G_FILE_ATTRIBUTE_STANDARD_NAME "," G_FILE_ATTRIBUTE_STANDARD_TYPE,
      G_FILE_QUERY_INFO_NONE,
      nullptr,
      &error);
  g_object_unref(directory);
  if (children == nullptr) {
    throwError(rt, error);
  }
  // Each entry, with the key it is sorted by, as GTK's file chooser sorts
  // names.
  std::vector<std::pair<std::string, FileSystemEntry>> entries;
  while (true) {
    GFileInfo* info = nullptr;
    GFile* child = nullptr;
    if (!g_file_enumerator_iterate(children, &info, &child, nullptr, &error)) {
      g_object_unref(children);
      throwError(rt, error);
    }
    if (info == nullptr) {
      break;
    }
    gchar* key =
        g_utf8_collate_key_for_filename(g_file_info_get_name(info), -1);
    gchar* childUri = g_file_get_uri(child);
    entries.emplace_back(
        key,
        FileSystemEntry{
            .uri = childUri,
            .directory =
                g_file_info_get_file_type(info) == G_FILE_TYPE_DIRECTORY});
    g_free(childUri);
    g_free(key);
  }
  g_object_unref(children);
  std::sort(entries.begin(), entries.end(), [](const auto& a, const auto& b) {
    return a.first < b.first;
  });
  std::vector<FileSystemEntry> result;
  result.reserve(entries.size());
  for (auto& entry : entries) {
    result.push_back(std::move(entry.second));
  }
  return result;
}

void FileSystemModule::remove(jsi::Runtime& rt, const std::string& uri) {
  GFile* file = fileFor(rt, uri);
  GError* error = nullptr;
  const bool removed = removeFile(file, &error);
  g_object_unref(file);
  if (!removed) {
    throwError(rt, error);
  }
}

AsyncPromise<std::string> FileSystemModule::readText(
    jsi::Runtime& rt,
    const std::string& uri) {
  GFile* file = fileFor(rt, uri);
  AsyncPromise<std::string> promise(rt, jsInvoker_);
  runInThread([file, promise]() mutable {
    gchar* contents = nullptr;
    gsize length = 0;
    GError* error = nullptr;
    if (!g_file_load_contents(
            file, nullptr, &contents, &length, nullptr, &error)) {
      reject(promise, error);
    } else if (!g_utf8_validate_len(contents, length, nullptr)) {
      promise.reject(Error("Not UTF-8 text"));
    } else {
      promise.resolve(std::string(contents, length));
    }
    g_free(contents);
    g_object_unref(file);
  });
  return promise;
}

AsyncPromise<Bytes> FileSystemModule::readBytes(
    jsi::Runtime& rt,
    const std::string& uri) {
  GFile* file = fileFor(rt, uri);
  AsyncPromise<Bytes> promise(rt, jsInvoker_);
  runInThread([file, promise]() mutable {
    gchar* contents = nullptr;
    gsize length = 0;
    GError* error = nullptr;
    if (g_file_load_contents(
            file, nullptr, &contents, &length, nullptr, &error)) {
      promise.resolve(
          Bytes{.buffer = std::make_shared<LoadedBuffer>(contents, length)});
    } else {
      reject(promise, error);
    }
    g_object_unref(file);
  });
  return promise;
}

AsyncPromise<> FileSystemModule::writeText(
    jsi::Runtime& rt,
    const std::string& uri,
    std::string text,
    bool append) {
  GFile* file = fileFor(rt, uri);
  AsyncPromise<> promise(rt, jsInvoker_);
  runInThread([file, promise, text = std::move(text), append]() mutable {
    GError* error = nullptr;
    if (writeFile(file, text, append, &error)) {
      promise.resolve();
    } else {
      reject(promise, error);
    }
    g_object_unref(file);
  });
  return promise;
}

AsyncPromise<> FileSystemModule::writeBytes(
    jsi::Runtime& rt,
    const std::string& uri,
    jsi::Object bytes,
    bool append) {
  // The Uint8Array's bytes, copied, as JavaScript may change them while they
  // are written.
  jsi::ArrayBuffer buffer =
      bytes.getPropertyAsObject(rt, "buffer").getArrayBuffer(rt);
  const auto offset =
      static_cast<size_t>(bytes.getProperty(rt, "byteOffset").asNumber());
  const auto length =
      static_cast<size_t>(bytes.getProperty(rt, "byteLength").asNumber());
  std::string contents(
      reinterpret_cast<const char*>(buffer.data(rt)) + offset, length);
  GFile* file = fileFor(rt, uri);
  AsyncPromise<> promise(rt, jsInvoker_);
  runInThread(
      [file, promise, contents = std::move(contents), append]() mutable {
        GError* error = nullptr;
        if (writeFile(file, contents, append, &error)) {
          promise.resolve();
        } else {
          reject(promise, error);
        }
        g_object_unref(file);
      });
  return promise;
}

AsyncPromise<> FileSystemModule::copy(
    jsi::Runtime& rt,
    const std::string& from,
    const std::string& to,
    bool overwrite) {
  requireFileUri(rt, to);
  GFile* source = fileFor(rt, from);
  GFile* destination = g_file_new_for_uri(to.c_str());
  AsyncPromise<> promise(rt, jsInvoker_);
  runInThread([source, destination, promise, overwrite]() mutable {
    GError* error = nullptr;
    if (g_file_copy(
            source,
            destination,
            overwrite ? G_FILE_COPY_OVERWRITE : G_FILE_COPY_NONE,
            nullptr,
            nullptr,
            nullptr,
            &error)) {
      promise.resolve();
    } else {
      reject(promise, error);
    }
    g_object_unref(destination);
    g_object_unref(source);
  });
  return promise;
}

AsyncPromise<> FileSystemModule::move(
    jsi::Runtime& rt,
    const std::string& from,
    const std::string& to,
    bool overwrite) {
  requireFileUri(rt, to);
  GFile* source = fileFor(rt, from);
  GFile* destination = g_file_new_for_uri(to.c_str());
  AsyncPromise<> promise(rt, jsInvoker_);
  runInThread([source, destination, promise, overwrite]() mutable {
    GError* error = nullptr;
    if (g_file_move(
            source,
            destination,
            overwrite ? G_FILE_COPY_OVERWRITE : G_FILE_COPY_NONE,
            nullptr,
            nullptr,
            nullptr,
            &error)) {
      promise.resolve();
    } else {
      reject(promise, error);
    }
    g_object_unref(destination);
    g_object_unref(source);
  });
  return promise;
}

AsyncPromise<std::optional<std::vector<std::string>>> FileSystemModule::open(
    jsi::Runtime& rt,
    FileSystemDialogOptions options,
    bool directory,
    bool multiple) {
  FileDialog dialog = dialogOf(
      rt,
      directory ? FileDialog::Kind::OpenDirectories
                : FileDialog::Kind::OpenFiles,
      std::move(options));
  dialog.multiple = multiple;
  AsyncPromise<std::optional<std::vector<std::string>>> promise(rt, jsInvoker_);
  runOnMainThread([dialog = std::move(dialog), promise]() {
    showFileDialog(dialog, [promise](FileDialogResult result) mutable {
      if (result.error.has_value()) {
        promise.reject(Error(*result.error));
      } else {
        promise.resolve(std::move(result.uris));
      }
    });
  });
  return promise;
}

AsyncPromise<std::optional<std::string>> FileSystemModule::save(
    jsi::Runtime& rt,
    FileSystemDialogOptions options,
    std::optional<std::string> name) {
  FileDialog dialog = dialogOf(rt, FileDialog::Kind::Save, std::move(options));
  dialog.name = std::move(name);
  AsyncPromise<std::optional<std::string>> promise(rt, jsInvoker_);
  runOnMainThread([dialog = std::move(dialog), promise]() {
    showFileDialog(dialog, [promise](FileDialogResult result) mutable {
      if (result.error.has_value()) {
        promise.reject(Error(*result.error));
      } else if (result.uris.has_value() && !result.uris->empty()) {
        promise.resolve(result.uris->front());
      } else {
        promise.resolve(std::nullopt);
      }
    });
  });
  return promise;
}

} // namespace rngtk::file_system
