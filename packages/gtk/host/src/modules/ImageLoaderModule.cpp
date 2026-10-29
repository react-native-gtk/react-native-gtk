#include "modules/ImageLoaderModule.h"

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

ImageLoaderModule::ImageLoaderModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    std::weak_ptr<ImageLoader> imageLoader)
    : NativeImageLoaderAndroidCxxSpec(std::move(jsInvoker)),
      imageLoader_(std::move(imageLoader)) {}

AsyncPromise<ImageSize> ImageLoaderModule::getSize(
    jsi::Runtime& rt,
    std::string uri) {
  return measure(
      rt,
      ImageSource{.type = ImageSource::Type::Remote, .uri = std::move(uri)});
}

AsyncPromise<ImageSize> ImageLoaderModule::getSizeWithHeaders(
    jsi::Runtime& rt,
    std::string uri,
    jsi::Object headers) {
  ImageSource source{.type = ImageSource::Type::Remote, .uri = std::move(uri)};
  auto names = headers.getPropertyNames(rt);
  for (size_t i = 0; i < names.size(rt); i++) {
    auto name = names.getValueAtIndex(rt, i).asString(rt);
    source.headers.emplace_back(
        name.utf8(rt), headers.getProperty(rt, name).toString(rt).utf8(rt));
  }
  return measure(rt, std::move(source));
}

AsyncPromise<ImageSize> ImageLoaderModule::measure(
    jsi::Runtime& rt,
    ImageSource source) {
  AsyncPromise<ImageSize> promise(rt, jsInvoker_);
  auto imageLoader = imageLoader_.lock();
  if (!imageLoader) {
    promise.reject("The image loader is gone");
    return promise;
  }
  imageLoader->load(
      source,
      GtkImageLoader::Callbacks{
          .onProgress = nullptr,
          .onLoad =
              [promise](const GtkImageLoader::Texture& texture) mutable {
                promise.resolve(
                    ImageSize{
                        .width = static_cast<double>(
                            gdk_texture_get_width(texture.get())),
                        .height = static_cast<double>(
                            gdk_texture_get_height(texture.get()))});
              },
          .onError =
              [promise](const ImageErrorInfo& error) mutable {
                promise.reject(error.error);
              }});
  return promise;
}

AsyncPromise<bool> ImageLoaderModule::prefetchImage(
    jsi::Runtime& rt,
    std::string uri,
    double requestId) {
  AsyncPromise<bool> promise(rt, jsInvoker_);
  auto imageLoader = imageLoader_.lock();
  if (!imageLoader) {
    promise.reject("The image loader is gone");
    return promise;
  }
  const int id = static_cast<int>(requestId);
  // A cached image ends the prefetch before load returns.
  auto done = std::make_shared<bool>(false);
  const auto ended = [prefetches = prefetches_, id, done] {
    std::scoped_lock lock(prefetches->mutex);
    *done = true;
    prefetches->cancels.erase(id);
  };
  auto cancel = imageLoader->load(
      ImageSource{.type = ImageSource::Type::Remote, .uri = std::move(uri)},
      GtkImageLoader::Callbacks{
          .onProgress = nullptr,
          .onLoad =
              [promise,
               ended](const GtkImageLoader::Texture& /*texture*/) mutable {
                ended();
                promise.resolve(true);
              },
          .onError =
              [promise, ended](const ImageErrorInfo& error) mutable {
                ended();
                promise.reject(error.error);
              }});
  std::scoped_lock lock(prefetches_->mutex);
  if (!*done) {
    prefetches_->cancels[id] = std::move(cancel);
  }
  return promise;
}

// Cancels a prefetch, as Image.abortPrefetch asks: its promise then never
// settles, as on Android.
void ImageLoaderModule::abortRequest(jsi::Runtime& /*rt*/, double requestId) {
  std::function<void()> cancel;
  {
    std::scoped_lock lock(prefetches_->mutex);
    auto entry = prefetches_->cancels.find(static_cast<int>(requestId));
    if (entry == prefetches_->cancels.end()) {
      return;
    }
    cancel = std::move(entry->second);
    prefetches_->cancels.erase(entry);
  }
  cancel();
}

// The images in the memory cache, which is all of the image loader's.
jsi::Object ImageLoaderModule::queryCache(jsi::Runtime& rt, jsi::Array uris) {
  jsi::Object result(rt);
  auto imageLoader = imageLoader_.lock();
  for (size_t i = 0; imageLoader && i < uris.size(rt); i++) {
    auto uri = uris.getValueAtIndex(rt, i).asString(rt).utf8(rt);
    if (imageLoader->isCached(uri)) {
      result.setProperty(rt, uri.c_str(), "memory");
    }
  }
  return result;
}

} // namespace rngtk
