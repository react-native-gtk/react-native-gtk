#pragma once

#include "images/ImageLoader.h"

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <react/bridging/Promise.h>

#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>

namespace facebook::react {

using ImageSize = NativeImageLoaderAndroidImageSize<double, double>;

template <>
struct Bridging<ImageSize>
    : NativeImageLoaderAndroidImageSizeBridging<ImageSize> {};

} // namespace facebook::react

namespace rngtk {

using namespace facebook::react;

// React Native's ImageLoader module, for Image.getSize, prefetch,
// abortPrefetch and queryCache, with the Android spec the platform's
// JavaScript takes, as Android's ImageLoaderModule. It loads with the host's
// image loader, which Image components share. JavaScript calls it on its
// thread.
class ImageLoaderModule
    : public NativeImageLoaderAndroidCxxSpec<ImageLoaderModule> {
 public:
  ImageLoaderModule(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::weak_ptr<ImageLoader> imageLoader);

  facebook::jsi::Object getConstants(facebook::jsi::Runtime& rt) {
    return facebook::jsi::Object(rt);
  }
  AsyncPromise<ImageSize> getSize(facebook::jsi::Runtime& rt, std::string uri);
  AsyncPromise<ImageSize> getSizeWithHeaders(
      facebook::jsi::Runtime& rt,
      std::string uri,
      facebook::jsi::Object headers);
  AsyncPromise<bool>
  prefetchImage(facebook::jsi::Runtime& rt, std::string uri, double requestId);
  void abortRequest(facebook::jsi::Runtime& rt, double requestId);
  facebook::jsi::Object queryCache(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Array uris);

 private:
  // The prefetches abortRequest can cancel, by request ID. Prefetches end on
  // the network thread.
  struct Prefetches {
    std::mutex mutex;
    std::unordered_map<int, std::function<void()>> cancels;
  };

  // Loads the image, for its size.
  AsyncPromise<ImageSize> measure(
      facebook::jsi::Runtime& rt,
      ImageSource source);

  std::weak_ptr<ImageLoader> imageLoader_;
  std::shared_ptr<Prefetches> prefetches_{std::make_shared<Prefetches>()};
};

} // namespace rngtk
