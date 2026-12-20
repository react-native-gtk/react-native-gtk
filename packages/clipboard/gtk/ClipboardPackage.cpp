#include <rngtk-clipboard/ClipboardPackage.h>

#include "ClipboardModule.h"

namespace rngtk::clipboard {

using namespace facebook::react;

namespace {

class ClipboardPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/clipboard";
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == ClipboardModule::kModuleName) {
      return std::make_shared<ClipboardModule>(context.jsInvoker());
    }
    return nullptr;
  }
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<ClipboardPackage>();
}

} // namespace rngtk::clipboard
