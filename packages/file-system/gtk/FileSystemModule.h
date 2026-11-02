#pragma once

#include <RNGtkFileSystemSpec/RNGtkFileSystemSpecJSI.h>

#include <memory>
#include <string>

namespace facebook::react {

using FileSystemDirectories =
    NativeFileSystemDirectories<std::string, std::string>;

template <>
struct Bridging<FileSystemDirectories>
    : NativeFileSystemDirectoriesBridging<FileSystemDirectories> {};

} // namespace facebook::react

namespace rngtk::file_system {

// src/NativeFileSystem.ts: the app's directories, and what Directory does on
// the file system, with GIO. Its methods block the JavaScript thread, as
// expo-file-system's synchronous ones do.
class FileSystemModule
    : public facebook::react::NativeFileSystemCxxSpec<FileSystemModule> {
 public:
  explicit FileSystemModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker);

  facebook::react::FileSystemDirectories getConstants(
      facebook::jsi::Runtime& rt);
  bool directoryExists(facebook::jsi::Runtime& rt, const std::string& uri);
  void createDirectory(
      facebook::jsi::Runtime& rt,
      const std::string& uri,
      bool intermediates);
};

} // namespace rngtk::file_system
