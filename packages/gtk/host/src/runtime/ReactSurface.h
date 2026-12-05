#pragma once

#include "app/DesktopSettings.h"
#include "app/WindowState.h"
#include "input/SurfacePointerHandler.h"
#include "input/SurfaceTouchHandler.h"
#include "mounting/GtkMountingManager.h"
#include "runtime/ReactHost.h"

#include <gtk/gtk.h>

#include <functional>
#include <memory>
#include <string>

namespace rngtk {

// One of the app's surfaces, which shows a root component, as iOS's
// RCTFabricSurface and Android's ReactSurfaceImpl: its view, the input on it,
// which becomes React Native's events, and its layout, at the window's size
// and scale, with the desktop's font scale and fonts, which it follows while
// it runs. As Android's, it runs its component once
// attached to the React host. Main thread only.
class ReactSurface : public WindowState::Observer,
                     public DesktopSettings::Observer {
 public:
  // `onResize` runs with each size GTK gives the view.
  static std::shared_ptr<ReactSurface> create(
      facebook::react::SurfaceId surfaceId,
      std::string moduleName,
      const std::shared_ptr<GtkMountingManager>& mountingManager,
      std::shared_ptr<const WindowState> windowState,
      std::shared_ptr<const DesktopSettings> desktopSettings,
      std::function<void(int width, int height)> onResize = nullptr);
  // Stops the surface, if it runs.
  ~ReactSurface() override;
  ReactSurface(const ReactSurface&) = delete;
  ReactSurface& operator=(const ReactSurface&) = delete;

  GtkWidget* view() const {
    return view_;
  }

  // The React host the surface runs on.
  void attach(std::weak_ptr<ReactHost> reactHost);

  // Runs the root component, unless it runs already. React Native runs it
  // once the app's JavaScript has loaded.
  void start();
  void stop();
  bool isRunning() const;

  void windowStateChanged(const WindowState& state) override;
  void desktopSettingsChanged(const DesktopSettings& settings) override;

 private:
  ReactSurface(
      facebook::react::SurfaceId surfaceId,
      std::string moduleName,
      const std::shared_ptr<GtkMountingManager>& mountingManager,
      std::shared_ptr<const WindowState> windowState,
      std::shared_ptr<const DesktopSettings> desktopSettings,
      std::function<void(int width, int height)> onResize);
  // Constrains the surface's layout as the window and the desktop say.
  void updateConstraints();

  const facebook::react::SurfaceId surfaceId_;
  const std::string moduleName_;
  std::weak_ptr<ReactHost> reactHost_;
  std::shared_ptr<const WindowState> windowState_;
  std::shared_ptr<const DesktopSettings> desktopSettings_;
  // The fonts' revision the surface's text was measured with.
  uint64_t fontsRevision_;
  // The mounting manager holds it.
  GtkWidget* view_;
  std::unique_ptr<SurfaceTouchHandler> touchHandler_;
  std::unique_ptr<SurfacePointerHandler> pointerHandler_;
};

} // namespace rngtk
