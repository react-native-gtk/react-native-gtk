#include "runtime/ReactSurface.h"

#include <react/renderer/core/LayoutConstraints.h>
#include <react/renderer/core/LayoutContext.h>

namespace rngtk {

using namespace facebook::react;

namespace {

// The surface fills its window exactly. GTK sizes are in logical pixels,
// which are React Native's density-independent pixels.
LayoutConstraints layoutConstraints(const WindowState::Metrics& metrics) {
  return LayoutConstraints{
      .minimumSize = metrics.window,
      .maximumSize = metrics.window,
      .layoutDirection = LayoutDirection::LeftToRight};
}

// Text scales with the desktop's text scaling, as iOS and Android scale it
// with their accessibility settings.
LayoutContext layoutContext(
    const WindowState::Metrics& metrics,
    const DesktopSettings& desktopSettings) {
  return LayoutContext{
      .pointScaleFactor = metrics.scale,
      .fontSizeMultiplier = desktopSettings.fontScale()};
}

} // namespace

std::shared_ptr<ReactSurface> ReactSurface::create(
    SurfaceId surfaceId,
    std::string moduleName,
    folly::dynamic initialProps,
    const std::shared_ptr<GtkMountingManager>& mountingManager,
    std::shared_ptr<const Windows> windows,
    std::shared_ptr<const DesktopSettings> desktopSettings,
    std::function<void(int width, int height)> onResize) {
  // The constructor is private, so make_shared cannot call it.
  auto surface = std::shared_ptr<ReactSurface>(new ReactSurface(
      surfaceId,
      std::move(moduleName),
      std::move(initialProps),
      mountingManager,
      std::move(windows),
      std::move(desktopSettings),
      std::move(onResize)));
  surface->windows_->addObserver(surface);
  surface->desktopSettings_->addObserver(surface);
  return surface;
}

ReactSurface::ReactSurface(
    SurfaceId surfaceId,
    std::string moduleName,
    folly::dynamic initialProps,
    const std::shared_ptr<GtkMountingManager>& mountingManager,
    std::shared_ptr<const Windows> windows,
    std::shared_ptr<const DesktopSettings> desktopSettings,
    std::function<void(int width, int height)> onResize)
    : surfaceId_(surfaceId),
      moduleName_(std::move(moduleName)),
      initialProps_(std::move(initialProps)),
      windows_(std::move(windows)),
      windowId_(surfaceId),
      desktopSettings_(std::move(desktopSettings)),
      fontsRevision_(desktopSettings_->textFonts()->revision),
      view_(
          mountingManager->createSurfaceView(surfaceId, std::move(onResize))) {
  const auto findTarget =
      [weakMountingManager = std::weak_ptr(mountingManager),
       surfaceId](Point point) -> std::optional<TouchTarget> {
    if (auto mountingManager = weakMountingManager.lock()) {
      return mountingManager->findTouchTarget(surfaceId, point);
    }
    return std::nullopt;
  };
  const auto isViewInside = [weakMountingManager = std::weak_ptr(
                                 mountingManager)](Tag tag, Tag ancestor) {
    auto mountingManager = weakMountingManager.lock();
    return mountingManager && mountingManager->isViewInside(tag, ancestor);
  };
  touchHandler_ = std::make_unique<SurfaceTouchHandler>(view_, findTarget);
  pointerHandler_ = std::make_unique<SurfacePointerHandler>(
      view_, *touchHandler_, findTarget, isViewInside);
}

ReactSurface::~ReactSurface() {
  stop();
}

void ReactSurface::attach(std::weak_ptr<ReactHost> reactHost) {
  reactHost_ = std::move(reactHost);
}

void ReactSurface::setWindow(SurfaceId windowId) {
  windowId_ = windowId;
  updateConstraints();
}

void ReactSurface::start() {
  auto reactHost = reactHost_.lock();
  const auto window = windows_->state(windowId_);
  if (!reactHost || !window || reactHost->isSurfaceRunning(surfaceId_)) {
    return;
  }
  fontsRevision_ = desktopSettings_->textFonts()->revision;
  reactHost->startSurface(
      surfaceId_,
      moduleName_,
      initialProps_,
      layoutConstraints(window->metrics),
      layoutContext(window->metrics, *desktopSettings_));
}

void ReactSurface::stop() {
  if (auto reactHost = reactHost_.lock();
      reactHost && reactHost->isSurfaceRunning(surfaceId_)) {
    reactHost->stopSurface(surfaceId_);
  }
}

bool ReactSurface::isRunning() const {
  auto reactHost = reactHost_.lock();
  return reactHost && reactHost->isSurfaceRunning(surfaceId_);
}

void ReactSurface::windowsChanged(const Windows& /*windows*/) {
  updateConstraints();
}

void ReactSurface::desktopSettingsChanged(const DesktopSettings& settings) {
  updateConstraints();
  // Text measures anew with other fonts, which nothing React Native lays out
  // with says.
  const auto revision = settings.textFonts()->revision;
  if (revision == fontsRevision_) {
    return;
  }
  fontsRevision_ = revision;
  if (auto reactHost = reactHost_.lock();
      reactHost && reactHost->isSurfaceRunning(surfaceId_)) {
    reactHost->remeasureSurface(surfaceId_);
  }
}

void ReactSurface::updateConstraints() {
  auto reactHost = reactHost_.lock();
  const auto window = windows_->state(windowId_);
  if (!reactHost || !window || !reactHost->isSurfaceRunning(surfaceId_)) {
    return;
  }
  // React Native ignores constraints that have not changed.
  reactHost->setSurfaceConstraints(
      surfaceId_,
      layoutConstraints(window->metrics),
      layoutContext(window->metrics, *desktopSettings_));
}

} // namespace rngtk
