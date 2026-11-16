#include <rngtk-portals/PortalsPackage.h>

#include "NotificationModule.h"
#include "NotificationResponses.h"

namespace rngtk::portals {

using namespace facebook::react;

namespace {

class PortalsPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/portals";
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == NotificationModule::kModuleName) {
      return std::make_shared<NotificationModule>(context.jsInvoker());
    }
    return nullptr;
  }

  // Adds the action notifications' responses come through, before the app
  // runs, so the desktop can start the app for one.
  void applicationCreated(GtkApplication* application) override {
    NotificationResponses::shared().addAction(application);
  }
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<PortalsPackage>();
}

} // namespace rngtk::portals
