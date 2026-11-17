#include <rngtk-video/VideoPackage.h>

#include <gst/gst.h>
#include <rngtk/ComponentRegistry.h>

#include "VideoPlayerModule.h"
#include "VideoViewComponentView.h"

namespace rngtk::video {

namespace {

class VideoPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/video";
  }

  void registerComponents(ComponentRegistry& registry) override {
    registry.add<VideoViewComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<VideoViewComponentView>(view);
    });
  }

  std::shared_ptr<facebook::react::TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == VideoPlayerModule::kModuleName) {
      return std::make_shared<VideoPlayerModule>(context.jsInvoker());
    }
    return nullptr;
  }

  // Initializes GStreamer before the app runs, as it asks of its users, and
  // stops the players that still play as the app ends, while GTK still runs.
  void applicationCreated(GtkApplication* application) override {
    gst_init(nullptr, nullptr);
    g_signal_connect(
        application,
        "shutdown",
        G_CALLBACK(+[](GApplication* /*application*/, gpointer /*data*/) {
          VideoPlayers::shared().releaseAll();
        }),
        nullptr);
  }
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<VideoPackage>();
}

} // namespace rngtk::video
