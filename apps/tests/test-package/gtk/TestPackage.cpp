#include <test-package/TestPackage.h>

#include <RNGtkTestPackageSpec/RNGtkTestPackageSpecJSI.h>
#include <react/renderer/components/RNGtkTestPackageSpec/ComponentDescriptors.h>
#include <react/renderer/components/RNGtkTestPackageSpec/EventEmitters.h>
#include <react/renderer/components/RNGtkTestPackageSpec/Props.h>
#include <rngtk/ComponentView.h>

#include <iostream>
#include <memory>
#include <string>
#include <vector>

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
  TestPackageModule(
      std::shared_ptr<CallInvoker> jsInvoker,
      std::vector<std::string> applicationEvents)
      : NativeTestPackageCxxSpec(std::move(jsInvoker)),
        applicationEvents_(std::move(applicationEvents)) {}

  std::string greet(facebook::jsi::Runtime& /*rt*/, const std::string& name) {
    return "Hello, " + name + ", from native code";
  }

  std::string getGtkVersion(facebook::jsi::Runtime& /*rt*/) {
    return std::to_string(gtk_get_major_version()) + "." +
        std::to_string(gtk_get_minor_version()) + "." +
        std::to_string(gtk_get_micro_version());
  }

  std::vector<std::string> getApplicationEvents(
      facebook::jsi::Runtime& /*rt*/) {
    return applicationEvents_;
  }

 private:
  const std::vector<std::string> applicationEvents_;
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
      const rngtk::ReactContext& context) override {
    if (name == TestPackageModule::kModuleName) {
      return std::make_shared<TestPackageModule>(
          context.jsInvoker(), applicationEvents_);
    }
    return nullptr;
  }

  void applicationCreated(GtkApplication* application) override {
    g_signal_connect(
        application,
        "startup",
        G_CALLBACK(+[](GApplication* /*application*/, gpointer package) {
          static_cast<TestPackage*>(package)->applicationEvents_.emplace_back(
              "startup");
        }),
        this);
    g_signal_connect(
        application,
        "window-added",
        G_CALLBACK(+[](GtkApplication* /*application*/,
                       GtkWindow* /*window*/,
                       gpointer package) {
          static_cast<TestPackage*>(package)->applicationEvents_.emplace_back(
              "window-added");
        }),
        this);
    // Which the test finds in the log, as nothing shows then.
    g_signal_connect(
        application,
        "shutdown",
        G_CALLBACK(+[](GApplication* /*application*/, gpointer /*package*/) {
          std::cerr << "TestPackage: shutdown, with GTK at "
                    << (gdk_display_get_default() != nullptr ? "work" : "rest")
                    << '\n';
        }),
        nullptr);
  }

 private:
  // Both come before the app's JavaScript, which reads them.
  std::vector<std::string> applicationEvents_;
};

} // namespace

std::unique_ptr<rngtk::Package> createTestPackage() {
  return std::make_unique<TestPackage>();
}

} // namespace testpackage
