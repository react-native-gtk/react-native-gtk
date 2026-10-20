#include <test-package/TestPackage.h>

#include <RNGtkTestPackageSpec/RNGtkTestPackageSpecJSI.h>
#include <react/renderer/components/RNGtkTestPackageSpec/ComponentDescriptors.h>
#include <react/renderer/components/RNGtkTestPackageSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkTestPackageSpec/Props.h>
#include <rngtk/ComponentView.h>

#include <memory>
#include <string>

namespace testpackage {

namespace {

using namespace facebook::react;

// Shows a TestButton, from src/TestButtonNativeComponent.ts, as a GtkButton:
// its label, and onClicked when it is clicked.
class TestButtonComponentView : public rngtk::ComponentView {
 public:
  explicit TestButtonComponentView(RngtkView* view)
      : ComponentView(view), button_(gtk_button_new()) {
    g_signal_connect(button_, "clicked", G_CALLBACK(onClicked), this);
    rngtk::setViewNativeChild(view_, button_);
  }

  ~TestButtonComponentView() override {
    g_signal_handlers_disconnect_by_data(button_, this);
    rngtk::setViewNativeChild(view_, nullptr);
  }

 protected:
  void updateProps(
      const Props::Shared& props,
      const Props::Shared& /*oldProps*/) override {
    gtk_button_set_label(
        GTK_BUTTON(button_),
        static_cast<const TestButtonProps&>(*props).label.c_str());
  }

 private:
  static void onClicked(GtkButton* /*button*/, gpointer componentView) {
    auto* self = static_cast<TestButtonComponentView*>(componentView);
    if (const auto* emitter = self->eventEmitterAs<TestButtonEventEmitter>()) {
      emitter->onClicked({});
    }
  }

  GtkWidget* button_;
};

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

  void registerComponents(rngtk::ComponentRegistry& registry) override {
    registry.add<TestButtonComponentDescriptor>([](RngtkView* view) {
      return std::make_shared<TestButtonComponentView>(view);
    });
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
