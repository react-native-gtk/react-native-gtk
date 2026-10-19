#include <test-package/TestPackage.h>

#include <RNGtkTestPackageSpec/RNGtkTestPackageSpecJSI.h>

#include <string>

namespace testpackage {

namespace {

using namespace facebook::react;

// Implements the C++ spec codegen generates from src/NativeTestPackage.ts.
class TestPackageModule : public NativeTestPackageCxxSpec<TestPackageModule> {
 public:
  explicit TestPackageModule(std::shared_ptr<CallInvoker> jsInvoker)
      : NativeTestPackageCxxSpec(std::move(jsInvoker)) {}

  std::string greet(facebook::jsi::Runtime& /*rt*/, const std::string& name) {
    return "Hello, " + name + ", from native code";
  }

  std::string getGtkVersion(facebook::jsi::Runtime& /*rt*/) {
    return std::to_string(gtk_get_major_version()) + "." +
        std::to_string(gtk_get_minor_version()) + "." +
        std::to_string(gtk_get_micro_version());
  }
};

class TestPackage : public rngtk::Package {
 public:
  std::string name() const override {
    return "rngtk-test-package";
  }

  std::shared_ptr<TurboModule> getTurboModule(
      const std::string& name,
      const std::shared_ptr<CallInvoker>& jsInvoker) override {
    if (name == TestPackageModule::kModuleName) {
      return std::make_shared<TestPackageModule>(jsInvoker);
    }
    return nullptr;
  }
};

} // namespace

std::unique_ptr<rngtk::Package> createTestPackage() {
  return std::make_unique<TestPackage>();
}

} // namespace testpackage
