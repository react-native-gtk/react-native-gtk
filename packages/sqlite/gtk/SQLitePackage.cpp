#include <rngtk-sqlite/SQLitePackage.h>

#include "SQLiteModule.h"

namespace rngtk::sqlite {

using namespace facebook::react;

namespace {

class SQLitePackage : public Package {
 public:
  std::string name() const override {
    return "@react-native-gtk/sqlite";
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const ReactContext& context) override {
    if (name == SQLiteModule::kModuleName) {
      return std::make_shared<SQLiteModule>(context.jsInvoker());
    }
    return nullptr;
  }
};

} // namespace

std::unique_ptr<Package> createPackage() {
  return std::make_unique<SQLitePackage>();
}

} // namespace rngtk::sqlite
