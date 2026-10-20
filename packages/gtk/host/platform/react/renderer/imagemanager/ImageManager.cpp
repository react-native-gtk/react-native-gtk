// The GTK platform's image manager: requests load with the host's
// GtkImageLoader. It replaces ReactCommon's placeholder in platform/cxx,
// which loads nothing.
//
// Responses carry the image as a std::shared_ptr<GdkTexture>, and errors as
// a std::shared_ptr<ImageErrorInfo>.

#include "GtkImageLoader.h"

#include <react/renderer/imagemanager/ImageManager.h>
#include <react/utils/ContextContainer.h>

#include <functional>
#include <mutex>

namespace facebook::react {

namespace {

// The loading of one request, which its observers resume and cancel.
class RequestLoad : public std::enable_shared_from_this<RequestLoad> {
 public:
  RequestLoad(std::shared_ptr<GtkImageLoader> loader, ImageSource source)
      : loader_(std::move(loader)), source_(std::move(source)) {}

  void setCoordinator(
      std::weak_ptr<const ImageResponseObserverCoordinator> coordinator) {
    coordinator_ = std::move(coordinator);
  }

  void start() {
    auto cancel = loader_->load(
        source_,
        GtkImageLoader::Callbacks{
            .onProgress =
                [coordinator = coordinator_](int64_t loaded, int64_t total) {
                  if (auto strongCoordinator = coordinator.lock()) {
                    strongCoordinator->nativeImageResponseProgress(
                        total > 0 ? static_cast<float>(loaded) /
                                static_cast<float>(total)
                                  : 0,
                        loaded,
                        total);
                  }
                },
            .onLoad =
                [coordinator = coordinator_](GtkImageLoader::Texture texture) {
                  if (auto strongCoordinator = coordinator.lock()) {
                    strongCoordinator->nativeImageResponseComplete(
                        ImageResponse{std::move(texture), nullptr});
                  }
                },
            .onError =
                [coordinator = coordinator_](const ImageErrorInfo& error) {
                  if (auto strongCoordinator = coordinator.lock()) {
                    strongCoordinator->nativeImageResponseFailed(
                        ImageLoadError{
                            std::make_shared<ImageErrorInfo>(error)});
                  }
                }});
    std::scoped_lock lock(mutex_);
    cancel_ = std::move(cancel);
  }

  void cancel() {
    std::function<void()> cancel;
    {
      std::scoped_lock lock(mutex_);
      cancel = std::move(cancel_);
    }
    if (cancel) {
      cancel();
    }
  }

 private:
  std::shared_ptr<GtkImageLoader> loader_;
  ImageSource source_;
  std::weak_ptr<const ImageResponseObserverCoordinator> coordinator_;
  std::mutex mutex_;
  std::function<void()> cancel_;
};

} // namespace

ImageManager::ImageManager(
    const std::shared_ptr<const ContextContainer>& contextContainer) {
  if (auto loader = contextContainer->find<std::shared_ptr<GtkImageLoader>>(
          GtkImageLoaderKey)) {
    self_ = new std::shared_ptr<GtkImageLoader>(std::move(*loader));
  }
}

ImageManager::~ImageManager() {
  delete static_cast<std::shared_ptr<GtkImageLoader>*>(self_);
}

ImageRequest ImageManager::requestImage(
    const ImageSource& imageSource,
    SurfaceId /*surfaceId*/,
    const ImageRequestParams& /*imageRequestParams*/,
    Tag /*tag*/) const {
  auto* loader = static_cast<std::shared_ptr<GtkImageLoader>*>(self_);
  if (loader == nullptr || imageSource.type == ImageSource::Type::Invalid ||
      imageSource.uri.empty()) {
    return {imageSource, nullptr};
  }
  // Starts now, and again when an observer comes after the coordinator has
  // handed out the image and dropped it.
  auto load = std::make_shared<RequestLoad>(*loader, imageSource);
  ImageRequest request{
      imageSource,
      nullptr,
      std::function<void()>{[load] { load->start(); }},
      std::function<void()>{[load] { load->cancel(); }}};
  load->setCoordinator(request.getSharedObserverCoordinator());
  load->start();
  return request;
}

} // namespace facebook::react
