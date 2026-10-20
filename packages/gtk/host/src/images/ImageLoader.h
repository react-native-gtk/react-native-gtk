#pragma once

#include <react/http/IHttpClient.h>
#include <react/io/IImageLoader.h>
#include <react/renderer/imagemanager/GtkImageLoader.h>

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <list>
#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <utility>

namespace rngtk {

using namespace facebook::react;

struct ImageLoad;

// Loads images for the image manager (GtkImageLoader), and for JavaScript's
// Image.getSize, prefetch and queryCache (IImageLoader): http and https URLs
// with the host's HTTP client, files, and data URIs. glycin decodes them in
// its sandbox, as GNOME applications do. Requests for an image already
// loading share its load, and decoded images stay in a memory cache of
// bounded size. Loads run on the network thread; any thread can start or
// cancel one.
class ImageLoader : public GtkImageLoader,
                    public IImageLoader,
                    public std::enable_shared_from_this<ImageLoader> {
 public:
  explicit ImageLoader(const HttpClientFactory& httpClientFactory);
  ~ImageLoader() override;

  std::function<void()> load(const ImageSource& source, Callbacks callbacks)
      override;

  void loadImage(
      const std::string& uri,
      const IImageLoaderOnLoadCallback&& onLoad) override;

  CacheStatus getCacheStatus(const std::string& uri) override;

 private:
  using DecodedCallback =
      std::function<void(const std::shared_ptr<ImageLoad>&, GdkTexture*)>;

  // Stops sharing `load` with new requests.
  void forget(const std::shared_ptr<ImageLoad>& load);
  void fetch(const std::shared_ptr<ImageLoad>& load);
  void fetchOverHttp(const std::shared_ptr<ImageLoad>& load);
  // Caches a decoded image, then ends its load with it.
  DecodedCallback finishDecoded();

  Texture cachedTexture(const std::string& uri);
  void cacheTexture(const std::string& uri, const Texture& texture);

  std::unique_ptr<IHttpClient> httpClient_;

  std::mutex loadsMutex_;
  // The loads that requests for the same image share, by URI.
  std::unordered_map<std::string, std::weak_ptr<ImageLoad>> loads_;
  std::atomic<uint64_t> nextWaiterId_{0};

  std::mutex cacheMutex_;
  // The most recently used first.
  std::list<std::pair<std::string, Texture>> cache_;
  std::unordered_map<std::string, decltype(cache_)::iterator> cacheIndex_;
  // In bytes of decoded pixels.
  size_t cacheSize_{0};
};

} // namespace rngtk
