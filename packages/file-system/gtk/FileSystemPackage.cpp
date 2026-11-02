#include <rngtk-file-system/FileSystemPackage.h>

#include "FileSystemModule.h"

namespace rngtk::file_system {

using namespace facebook::react;

namespace {

class FileSystemPackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/file-system";
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == FileSystemModule::kModuleName) {
      return std::make_shared<FileSystemModule>(context.jsInvoker());
    }
    return nullptr;
  }
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<FileSystemPackage>();
}

} // namespace rngtk::file_system
