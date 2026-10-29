#pragma once

#include "network/BlobStore.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <react/bridging/Promise.h>

#include <memory>
#include <string>

namespace rngtk {

// React Native's FileReader module, as Android's: a Blob's bytes, from the
// host's blob store, as text in the encoding JavaScript asks for, or as a
// data URL, which readAsArrayBuffer decodes too. fetch's text() and json()
// read Blobs with it. JavaScript calls it on its thread.
class FileReaderModule
    : public facebook::react::NativeFileReaderModuleCxxSpec<FileReaderModule> {
 public:
  FileReaderModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::shared_ptr<BlobStore> blobs);

  facebook::react::AsyncPromise<std::string> readAsDataURL(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object data);
  facebook::react::AsyncPromise<std::string> readAsText(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object data,
      std::string encoding);

 private:
  std::shared_ptr<BlobStore> blobs_;
};

} // namespace rngtk
