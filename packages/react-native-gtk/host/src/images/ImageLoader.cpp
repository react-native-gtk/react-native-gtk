#include "images/ImageLoader.h"

#include "network/NetworkThread.h"

#include <folly/io/IOBuf.h>
#include <glycin-gtk4.h>
#include <glycin.h>

#include <vector>

namespace rngtk {

namespace {

constexpr size_t kCacheCapacity = 64 * 1024 * 1024;

size_t textureSize(GdkTexture* texture) {
  // About four bytes a pixel, whatever the format.
  return static_cast<size_t>(gdk_texture_get_width(texture)) *
      static_cast<size_t>(gdk_texture_get_height(texture)) * 4;
}

// Requests that send nothing and get the same image every time, which can
// share a load and its result.
bool isShareable(const ImageSource& source) {
  return (source.method.empty() || source.method == "GET") &&
      source.body.empty() && source.headers.empty() &&
      !source.uri.starts_with("data:");
}

// Decodes a data URI's payload: data:[<media type>][;base64],<data>.
GBytes* dataUriBytes(const std::string& uri) {
  const auto comma = uri.find(',');
  if (comma == std::string::npos) {
    return nullptr;
  }
  const std::string header = uri.substr(0, comma);
  const std::string payload = uri.substr(comma + 1);
  if (header.ends_with(";base64")) {
    gsize length = 0;
    guchar* data = g_base64_decode(payload.c_str(), &length);
    return g_bytes_new_take(data, length);
  }
  return g_uri_unescape_bytes(payload.c_str(), -1, nullptr, nullptr);
}

} // namespace

// One image's loading, fetching then decoding it, for every request that
// waits for it. Network thread only, apart from adding and removing waiters.
struct ImageLoad {
  explicit ImageLoad(ImageSource source) : source(std::move(source)) {}

  ~ImageLoad() {
    g_object_unref(cancellable);
  }

  ImageLoad(const ImageLoad&) = delete;
  ImageLoad& operator=(const ImageLoad&) = delete;

  // Returns false when the load has ended, and cannot take more waiters.
  bool addWaiter(uint64_t id, GtkImageLoader::Callbacks callbacks) {
    std::scoped_lock lock(mutex);
    if (ended) {
      return false;
    }
    waiters.emplace_back(id, std::move(callbacks));
    return true;
  }

  // Returns whether no waiter is left.
  bool removeWaiter(uint64_t id) {
    std::scoped_lock lock(mutex);
    std::erase_if(
        waiters, [id](const auto& waiter) { return waiter.first == id; });
    return waiters.empty();
  }

  bool isActive() const {
    return !g_cancellable_is_cancelled(cancellable);
  }

  void cancel() {
    g_cancellable_cancel(cancellable);
    if (httpRequest) {
      httpRequest->cancel();
    }
  }

  void progress(int64_t loaded, int64_t total) {
    for (const auto& callbacks : currentWaiters()) {
      if (callbacks.onProgress) {
        callbacks.onProgress(loaded, total);
      }
    }
  }

  void fail(const ImageErrorInfo& error) {
    for (const auto& callbacks : end()) {
      callbacks.onError(error);
    }
  }

  void fail(const std::string& message) {
    fail(ImageErrorInfo{.error = message});
  }

  void succeed(const GtkImageLoader::Texture& texture) {
    for (const auto& callbacks : end()) {
      callbacks.onLoad(texture);
    }
  }

  ImageSource source;
  GCancellable* cancellable{g_cancellable_new()};
  std::unique_ptr<http::IRequestToken> httpRequest;
  // The HTTP response, when the image comes from a server.
  uint16_t responseCode{0};
  http::Headers responseHeaders;
  std::string body;

 private:
  std::vector<GtkImageLoader::Callbacks> currentWaiters() {
    std::scoped_lock lock(mutex);
    std::vector<GtkImageLoader::Callbacks> result;
    for (const auto& [id, callbacks] : waiters) {
      result.push_back(callbacks);
    }
    return result;
  }

  // Ends the load, unless it was cancelled, and returns its waiters.
  std::vector<GtkImageLoader::Callbacks> end() {
    if (!isActive()) {
      return {};
    }
    auto result = currentWaiters();
    std::scoped_lock lock(mutex);
    ended = true;
    waiters.clear();
    return result;
  }

  std::mutex mutex;
  std::vector<std::pair<uint64_t, GtkImageLoader::Callbacks>> waiters;
  bool ended{false};
};

namespace {

using LoadPtr = std::shared_ptr<ImageLoad>;

// What glycin's asynchronous calls take: the load, and where it goes next.
struct DecodeStep {
  LoadPtr load;
  std::function<void(const LoadPtr&, GdkTexture*)> onDecoded;
};

void onFrame(GObject* image, GAsyncResult* result, gpointer data) {
  std::unique_ptr<DecodeStep> step{static_cast<DecodeStep*>(data)};
  GError* error = nullptr;
  GlyFrame* frame =
      gly_image_next_frame_finish(GLY_IMAGE(image), result, &error);
  // Owned since gly_loader_load_finish.
  g_object_unref(image);
  if (frame == nullptr) {
    step->load->fail(error->message);
    g_error_free(error);
    return;
  }
  GdkTexture* texture = gly_gtk_frame_get_texture(frame);
  g_object_unref(frame);
  step->onDecoded(step->load, texture);
}

void onImage(GObject* loader, GAsyncResult* result, gpointer data) {
  std::unique_ptr<DecodeStep> step{static_cast<DecodeStep*>(data)};
  GError* error = nullptr;
  GlyImage* image = gly_loader_load_finish(GLY_LOADER(loader), result, &error);
  // Owned since its creation.
  g_object_unref(loader);
  if (image == nullptr) {
    step->load->fail(error->message);
    g_error_free(error);
    return;
  }
  GCancellable* cancellable = step->load->cancellable;
  // Only the first frame of an animation, for now.
  gly_image_next_frame_async(image, cancellable, onFrame, step.release());
}

// Decodes with `loader`, which it takes ownership of.
void decode(
    const LoadPtr& load,
    GlyLoader* loader,
    std::function<void(const LoadPtr&, GdkTexture*)> onDecoded) {
  gly_loader_load_async(
      loader,
      load->cancellable,
      onImage,
      new DecodeStep{.load = load, .onDecoded = std::move(onDecoded)});
}

} // namespace

ImageLoader::ImageLoader(const HttpClientFactory& httpClientFactory)
    : httpClient_(httpClientFactory()) {}

ImageLoader::~ImageLoader() = default;

std::function<void()> ImageLoader::load(
    const ImageSource& source,
    Callbacks callbacks) {
  const auto cache = source.cache;
  if (cache != ImageSource::CacheStategy::Reload) {
    if (auto texture = cachedTexture(source.uri)) {
      callbacks.onLoad(std::move(texture));
      return [] {};
    }
  }
  if (cache == ImageSource::CacheStategy::OnlyIfCached) {
    callbacks.onError(ImageErrorInfo{.error = "The image is not cached"});
    return [] {};
  }

  const uint64_t id = nextWaiterId_++;
  LoadPtr load;
  bool started = false;
  {
    std::scoped_lock lock(loadsMutex_);
    if (isShareable(source) && cache != ImageSource::CacheStategy::Reload) {
      if (auto existing = loads_.find(source.uri); existing != loads_.end()) {
        if (auto shared = existing->second.lock();
            shared && shared->addWaiter(id, callbacks)) {
          load = std::move(shared);
        }
      }
    }
    if (!load) {
      load = std::make_shared<ImageLoad>(source);
      load->addWaiter(id, std::move(callbacks));
      if (isShareable(source)) {
        loads_[source.uri] = load;
      }
      started = true;
    }
  }
  if (started) {
    NetworkThread::post([weakThis = weak_from_this(), load] {
      if (auto strongThis = weakThis.lock()) {
        strongThis->fetch(load);
      }
    });
  }
  return [weakThis = weak_from_this(), weakLoad = std::weak_ptr(load), id] {
    auto load = weakLoad.lock();
    if (!load || !load->removeWaiter(id)) {
      return;
    }
    // The last waiter is gone.
    if (auto strongThis = weakThis.lock()) {
      strongThis->forget(load);
    }
    NetworkThread::post([load] { load->cancel(); });
  };
}

void ImageLoader::forget(const LoadPtr& load) {
  std::scoped_lock lock(loadsMutex_);
  if (auto entry = loads_.find(load->source.uri);
      entry != loads_.end() && entry->second.lock() == load) {
    loads_.erase(entry);
  }
}

void ImageLoader::fetch(const LoadPtr& load) {
  if (!load->isActive()) {
    return;
  }
  const auto& uri = load->source.uri;
  const char* scheme = g_uri_peek_scheme(uri.c_str());
  const std::string_view schemeView = scheme != nullptr ? scheme : "";
  if (schemeView == "http" || schemeView == "https") {
    fetchOverHttp(load);
  } else if (schemeView == "file" || uri.starts_with('/')) {
    // glycin reads the file itself.
    GFile* file = schemeView == "file" ? g_file_new_for_uri(uri.c_str())
                                       : g_file_new_for_path(uri.c_str());
    decode(load, gly_loader_new(file), finishDecoded());
    g_object_unref(file);
  } else if (schemeView == "data") {
    GBytes* bytes = dataUriBytes(uri);
    if (bytes == nullptr) {
      forget(load);
      load->fail("Invalid data URI");
      return;
    }
    decode(load, gly_loader_new_for_bytes(bytes), finishDecoded());
    g_bytes_unref(bytes);
  } else {
    forget(load);
    load->fail("Unsupported image URI: " + uri);
  }
}

void ImageLoader::fetchOverHttp(const LoadPtr& load) {
  const auto& source = load->source;
  http::NetworkCallbacks callbacks{
      .onResponse =
          [load](uint16_t responseCode, http::Headers headers) {
            load->responseCode = responseCode;
            load->responseHeaders = std::move(headers);
          },
      .onBody =
          [load](std::unique_ptr<folly::IOBuf> body) {
            const auto range = body->coalesce();
            load->body.assign(
                reinterpret_cast<const char*>(range.data()), range.size());
          },
      .onBodyProgress =
          [load](int64_t loaded, int64_t total) {
            if (load->isActive()) {
              load->progress(loaded, total);
            }
          },
      .onResponseComplete =
          [weakThis = weak_from_this(), load](
              std::string error, bool /*timeoutError*/) {
            auto strongThis = weakThis.lock();
            if (!strongThis || !load->isActive()) {
              return;
            }
            if (!error.empty() || load->responseCode >= 400) {
              strongThis->forget(load);
              if (!error.empty()) {
                load->fail(error);
              } else {
                load->fail(
                    ImageErrorInfo{
                        .error = "The server answered with status " +
                            std::to_string(load->responseCode),
                        .responseCode = load->responseCode,
                        .httpResponseHeaders = load->responseHeaders});
              }
              return;
            }
            GBytes* bytes = g_bytes_new(load->body.data(), load->body.size());
            load->body.clear();
            decode(
                load,
                gly_loader_new_for_bytes(bytes),
                strongThis->finishDecoded());
            g_bytes_unref(bytes);
          },
      .sendProgressUpdates = true};
  http::Body body;
  if (!source.body.empty()) {
    body.string = source.body;
  }
  load->httpRequest = httpClient_->sendRequest(
      std::move(callbacks),
      source.method.empty() ? "GET" : source.method,
      source.uri,
      source.headers,
      body);
}

ImageLoader::DecodedCallback ImageLoader::finishDecoded() {
  return
      [weakThis = weak_from_this()](const LoadPtr& load, GdkTexture* texture) {
        Texture shared{
            texture, [](GdkTexture* texture) { g_object_unref(texture); }};
        if (auto strongThis = weakThis.lock()) {
          // Cached before the load is forgotten, so a request coming in between
          // finds the image.
          if (isShareable(load->source)) {
            strongThis->cacheTexture(load->source.uri, shared);
          }
          strongThis->forget(load);
        }
        load->succeed(shared);
      };
}

void ImageLoader::loadImage(
    const std::string& uri,
    const IImageLoaderOnLoadCallback&& onLoad) {
  load(
      ImageSource{.type = ImageSource::Type::Remote, .uri = uri},
      Callbacks{
          .onProgress = nullptr,
          .onLoad =
              [onLoad](const Texture& texture) {
                onLoad(
                    gdk_texture_get_width(texture.get()),
                    gdk_texture_get_height(texture.get()),
                    nullptr);
              },
          .onError =
              [onLoad](const ImageErrorInfo& error) {
                onLoad(0, 0, error.error.c_str());
              }});
}

IImageLoader::CacheStatus ImageLoader::getCacheStatus(const std::string& uri) {
  std::scoped_lock lock(cacheMutex_);
  return cacheIndex_.contains(uri) ? CacheStatus::Memory : CacheStatus::None;
}

GtkImageLoader::Texture ImageLoader::cachedTexture(const std::string& uri) {
  std::scoped_lock lock(cacheMutex_);
  auto entry = cacheIndex_.find(uri);
  if (entry == cacheIndex_.end()) {
    return nullptr;
  }
  cache_.splice(cache_.begin(), cache_, entry->second);
  return entry->second->second;
}

void ImageLoader::cacheTexture(const std::string& uri, const Texture& texture) {
  const size_t size = textureSize(texture.get());
  if (size > kCacheCapacity) {
    return;
  }
  std::scoped_lock lock(cacheMutex_);
  if (auto entry = cacheIndex_.find(uri); entry != cacheIndex_.end()) {
    cacheSize_ -= textureSize(entry->second->second.get());
    cache_.erase(entry->second);
    cacheIndex_.erase(entry);
  }
  cache_.emplace_front(uri, texture);
  cacheIndex_[uri] = cache_.begin();
  cacheSize_ += size;
  while (cacheSize_ > kCacheCapacity) {
    const auto& [oldUri, oldTexture] = cache_.back();
    cacheSize_ -= textureSize(oldTexture.get());
    cacheIndex_.erase(oldUri);
    cache_.pop_back();
  }
}

} // namespace rngtk
