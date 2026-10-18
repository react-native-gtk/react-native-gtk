#pragma once

// What the GTK platform's image manager loads images with. The host
// implements it and puts it in React Native's context container.

#include <react/renderer/imagemanager/primitives.h>

#include <gdk/gdk.h>

#include <cstdint>
#include <functional>
#include <memory>

namespace facebook::react {

// Context container key for the image loader, as a
// std::shared_ptr<GtkImageLoader>.
inline constexpr char GtkImageLoaderKey[] = "RNGtkImageLoader";

class GtkImageLoader {
 public:
  using Texture = std::shared_ptr<GdkTexture>;

  struct Callbacks {
    std::function<void(int64_t loaded, int64_t total)> onProgress;
    std::function<void(Texture texture)> onLoad;
    std::function<void(const ImageErrorInfo& error)> onError;
  };

  virtual ~GtkImageLoader() = default;

  // Starts loading `source`, and returns a function that cancels it.
  // Callbacks run on any thread, possibly before this returns or shortly
  // after the load is cancelled. Either onLoad or onError ends a load that
  // is not cancelled.
  virtual std::function<void()> load(
      const ImageSource& source,
      Callbacks callbacks) = 0;
};

} // namespace facebook::react
