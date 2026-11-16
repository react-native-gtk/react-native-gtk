#pragma once

#include <RNGtkFileSystemSpec/RNGtkFileSystemSpecJSI.h>
#include <react/bridging/Promise.h>

#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace rngtk::file_system {

// A file's bytes, which JavaScript gets as an ArrayBuffer without a copy.
struct Bytes {
  std::shared_ptr<facebook::jsi::MutableBuffer> buffer;
};

} // namespace rngtk::file_system

namespace facebook::react {

using FileSystemDirectories =
    NativeFileSystemDirectories<std::string, std::string>;

template <>
struct Bridging<FileSystemDirectories>
    : NativeFileSystemDirectoriesBridging<FileSystemDirectories> {};

using FileSystemFileInfo =
    NativeFileSystemFileInfo<double, std::string, double>;

template <>
struct Bridging<FileSystemFileInfo>
    : NativeFileSystemFileInfoBridging<FileSystemFileInfo> {};

using FileSystemEntry = NativeFileSystemEntry<std::string, bool>;

template <>
struct Bridging<FileSystemEntry>
    : NativeFileSystemEntryBridging<FileSystemEntry> {};

using FileSystemFileFilter =
    NativeFileSystemFileFilter<std::string, std::vector<std::string>>;

template <>
struct Bridging<FileSystemFileFilter>
    : NativeFileSystemFileFilterBridging<FileSystemFileFilter> {};

using FileSystemDialogOptions = NativeFileSystemDialogOptions<
    std::optional<std::string>,
    std::optional<std::vector<FileSystemFileFilter>>,
    std::optional<std::string>>;

template <>
struct Bridging<FileSystemDialogOptions>
    : NativeFileSystemDialogOptionsBridging<FileSystemDialogOptions> {};

template <>
struct Bridging<rngtk::file_system::Bytes> {
  static jsi::Object toJs(
      jsi::Runtime& rt,
      const rngtk::file_system::Bytes& bytes) {
    return jsi::ArrayBuffer(rt, bytes.buffer);
  }
};

} // namespace facebook::react

namespace rngtk::file_system {

// src/NativeFileSystem.ts: the app's directories, and files and directories,
// with GIO. What is quick blocks the JavaScript thread; reading, writing and
// copying files runs on GIO's worker threads, which settle the promise. File
// dialogs show on the main thread (FileDialog.h).
class FileSystemModule
    : public facebook::react::NativeFileSystemCxxSpec<FileSystemModule> {
 public:
  explicit FileSystemModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);

  facebook::react::FileSystemDirectories getConstants(
      facebook::jsi::Runtime& rt);
  bool directoryExists(facebook::jsi::Runtime& rt, const std::string& uri);
  bool fileExists(facebook::jsi::Runtime& rt, const std::string& uri);
  void createDirectory(
      facebook::jsi::Runtime& rt,
      const std::string& uri,
      bool intermediates);
  std::optional<facebook::react::FileSystemFileInfo> info(
      facebook::jsi::Runtime& rt,
      const std::string& uri);
  std::vector<facebook::react::FileSystemEntry> list(
      facebook::jsi::Runtime& rt,
      const std::string& uri);
  void remove(facebook::jsi::Runtime& rt, const std::string& uri);
  facebook::react::AsyncPromise<std::string> readText(
      facebook::jsi::Runtime& rt,
      const std::string& uri);
  facebook::react::AsyncPromise<Bytes> readBytes(
      facebook::jsi::Runtime& rt,
      const std::string& uri);
  facebook::react::AsyncPromise<> writeText(
      facebook::jsi::Runtime& rt,
      const std::string& uri,
      std::string text,
      bool append);
  facebook::react::AsyncPromise<> writeBytes(
      facebook::jsi::Runtime& rt,
      const std::string& uri,
      facebook::jsi::Object bytes,
      bool append);
  facebook::react::AsyncPromise<> copy(
      facebook::jsi::Runtime& rt,
      const std::string& from,
      const std::string& to,
      bool overwrite);
  facebook::react::AsyncPromise<> move(
      facebook::jsi::Runtime& rt,
      const std::string& from,
      const std::string& to,
      bool overwrite);
  facebook::react::AsyncPromise<std::optional<std::vector<std::string>>> open(
      facebook::jsi::Runtime& rt,
      facebook::react::FileSystemDialogOptions options,
      bool directory,
      bool multiple);
  facebook::react::AsyncPromise<std::optional<std::string>> save(
      facebook::jsi::Runtime& rt,
      facebook::react::FileSystemDialogOptions options,
      std::optional<std::string> name);
};

} // namespace rngtk::file_system
