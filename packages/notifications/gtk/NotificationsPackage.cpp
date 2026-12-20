#include <rngtk-notifications/NotificationsPackage.h>

#include "NotificationModule.h"
#include "NotificationResponses.h"

namespace rngtk::notifications {

using namespace facebook::react;

namespace {

class NotificationsPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/notifications";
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
  return std::make_unique<NotificationsPackage>();
}

} // namespace rngtk::notifications
