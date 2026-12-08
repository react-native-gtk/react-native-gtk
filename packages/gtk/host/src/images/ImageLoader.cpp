#include "images/ImageLoader.h"

#include "network/Bytes.h"
#include "network/HttpRequest.h"
#include "network/LocalResources.h"
#include "network/NetworkThread.h"

#include <glog/logging.h>
#include <glycin-gtk4.h>
#include <glycin.h>

#include <vector>

namespace rngtk {

using namespace facebook::react;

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

} // namespace

// One image's loading, fetching then decoding it, for every request that
// waits for it. Network thread only, apart from adding and removing waiters.
struct ImageLoad {
  explicit ImageLoad(ImageSource source) : source(std::move(source)) {}

  ~ImageLoad() {
    g_clear_object(&cancellable);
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
    const auto waiters = end();
#ifdef RNGTK_DEV
    // Only onError tells JavaScript, and an image without one shows nothing
    // and says nothing. Not a cancelled load's.
    if (!waiters.empty()) {
      LOG(WARNING) << "Could not load the image " << source.uri << ": "
                   << error.error;
    }
#endif
    for (const auto& callbacks : waiters) {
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
  std::shared_ptr<HttpRequest> httpRequest;
  // The HTTP response, when the image comes from a server.
  guint responseCode{0};
  HttpHeaders responseHeaders;
  int64_t received{0};
  int64_t total{-1};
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
  // Owned since gly_loader_load_finish.
  g_autoptr(GlyImage) owned = GLY_IMAGE(image);
  g_autoptr(GError) error = nullptr;
  g_autoptr(GlyFrame) frame =
      gly_image_next_frame_finish(owned, result, &error);
  if (frame == nullptr) {
    step->load->fail(error->message);
    return;
  }
  step->onDecoded(step->load, gly_gtk_frame_get_texture(frame));
}

void onImage(GObject* loader, GAsyncResult* result, gpointer data) {
  std::unique_ptr<DecodeStep> step{static_cast<DecodeStep*>(data)};
  // Owned since its creation.
  g_autoptr(GlyLoader) owned = GLY_LOADER(loader);
  g_autoptr(GError) error = nullptr;
  g_autoptr(GlyImage) image = gly_loader_load_finish(owned, result, &error);
  if (image == nullptr) {
    step->load->fail(error->message);
    return;
  }
  GCancellable* cancellable = step->load->cancellable;
  // Only the first frame of an animation, for now. onFrame owns the image.
  gly_image_next_frame_async(
      static_cast<GlyImage*>(g_steal_pointer(&image)),
      cancellable,
      onFrame,
      step.release());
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

ImageLoader::ImageLoader(std::shared_ptr<BlobStore> blobs)
    : blobs_(std::move(blobs)) {}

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
    g_autoptr(GFile) file = schemeView == "file"
        ? g_file_new_for_uri(uri.c_str())
        : g_file_new_for_path(uri.c_str());
    decode(load, gly_loader_new(file), finishDecoded());
  } else if (schemeView == "data" || schemeView == "blob") {
    std::string mediaType;
    g_autoptr(GBytes) bytes =
        schemeView == "data" ? dataUriBytes(uri, mediaType) : blobs_->get(uri);
    if (bytes == nullptr) {
      forget(load);
      load->fail(
          schemeView == "data" ? "Invalid data URI" : "The Blob was released");
      return;
    }
    decode(load, gly_loader_new_for_bytes(bytes), finishDecoded());
  } else {
    forget(load);
    load->fail("Unsupported image URI: " + uri);
  }
}

void ImageLoader::fetchOverHttp(const LoadPtr& load) {
  const auto& source = load->source;
  SoupMessage* message = soup_message_new(
      source.method.empty() ? "GET" : source.method.c_str(),
      source.uri.c_str());
  if (message == nullptr) {
    forget(load);
    load->fail("Invalid image URI: " + source.uri);
    return;
  }
  SoupMessageHeaders* headers = soup_message_get_request_headers(message);
  for (const auto& [name, value] : source.headers) {
    soup_message_headers_append(headers, name.c_str(), value.c_str());
  }
  if (!source.body.empty()) {
    g_autoptr(GBytes) body =
        g_bytes_new(source.body.data(), source.body.size());
    soup_message_set_request_body_from_bytes(message, nullptr, body);
  }
  load->httpRequest = HttpRequest::send(
      message,
      /*timeoutMs=*/0,
      HttpRequest::Callbacks{
          .onResponse =
              [load](const HttpRequest::Response& response) {
                load->responseCode = response.status;
                load->responseHeaders = response.headers;
                load->total = response.contentLength;
              },
          .onData =
              [load](const char* data, size_t size) {
                load->body.append(data, size);
                load->received += static_cast<int64_t>(size);
                if (load->isActive()) {
                  load->progress(load->received, load->total);
                }
              },
          .onComplete =
              [weakThis = weak_from_this(), load](
                  const std::string& error, bool /*timedOut*/) {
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
                            .responseCode =
                                static_cast<int>(load->responseCode),
                            .httpResponseHeaders = load->responseHeaders});
                  }
                  return;
                }
                g_autoptr(GBytes) bytes = takeBytes(std::move(load->body));
                decode(
                    load,
                    gly_loader_new_for_bytes(bytes),
                    strongThis->finishDecoded());
              }});
}

ImageLoader::DecodedCallback ImageLoader::finishDecoded() {
  return
      [weakThis = weak_from_this()](const LoadPtr& load, GdkTexture* texture) {
        Texture shared{texture, g_object_unref};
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

bool ImageLoader::isCached(const std::string& uri) {
  std::scoped_lock lock(cacheMutex_);
  return cacheIndex_.contains(uri);
}

bool ImageLoader::isLoading() {
  std::scoped_lock lock(loadsMutex_);
  // A load that has ended has no owner left.
  return std::ranges::any_of(
      loads_, [](const auto& entry) { return !entry.second.expired(); });
}

void ImageLoader::memoryWarning() {
  std::scoped_lock lock(cacheMutex_);
  cache_.clear();
  cacheIndex_.clear();
  cacheSize_ = 0;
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
