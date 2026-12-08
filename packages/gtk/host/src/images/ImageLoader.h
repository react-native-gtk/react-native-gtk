#pragma once

#include "app/MemoryWarnings.h"
#include "blob/BlobStore.h"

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

struct ImageLoad;

// Loads images for the image manager (GtkImageLoader), and for JavaScript's
// Image.getSize, prefetch and queryCache (ImageLoaderModule): http and https
// URLs, files, data URIs, and Blobs, by URL.createObjectURL's URLs, from
// `blobs`. glycin decodes them in its sandbox, as GNOME applications do.
// Requests for an image already loading share its load, and decoded images
// stay in a memory cache of bounded size, which empties as memory is low,
// as iOS's does. Loads run on the network thread; any thread can start or
// cancel one.
class ImageLoader : public facebook::react::GtkImageLoader,
                    public MemoryWarnings::Observer,
                    public std::enable_shared_from_this<ImageLoader> {
 public:
  // Where the host's context container holds it, as a
  // std::shared_ptr<ImageLoader>, apart from React Native's image manager's
  // GtkImageLoaderKey.
  static constexpr char kContextContainerKey[] = "RNGtkImageLoaderImpl";

  explicit ImageLoader(std::shared_ptr<BlobStore> blobs);
  ~ImageLoader() override;

  std::function<void()> load(
      const facebook::react::ImageSource& source,
      Callbacks callbacks) override;

  // Whether the image is in the memory cache.
  bool isCached(const std::string& uri);

  // Whether an image is loading or decoding. Any thread.
  bool isLoading();

  void memoryWarning() override;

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

  std::shared_ptr<BlobStore> blobs_;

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
