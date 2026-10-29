#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <jserrorhandler/JsErrorHandler.h>

#include <memory>
#include <string>

namespace rngtk {

// React Native's ExceptionsManager module, as Android's: JavaScript reports
// its errors, which go to the React instance's error handler, `onJsError`, as
// the errors React Native's C++ catches do. LogBox shows them in development
// builds itself. JavaScript calls it on its thread.
class ExceptionsManagerModule
    : public facebook::react::NativeExceptionsManagerCxxSpec<
          ExceptionsManagerModule> {
 public:
  ExceptionsManagerModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      facebook::react::JsErrorHandler::OnJsError onJsError);

  void reportFatalException(
      facebook::jsi::Runtime& rt,
      std::string message,
      facebook::jsi::Array stack,
      double exceptionId);
  void reportSoftException(
      facebook::jsi::Runtime& rt,
      std::string message,
      facebook::jsi::Array stack,
      double exceptionId);
  void reportException(facebook::jsi::Runtime& rt, facebook::jsi::Object data);
  // LogBox has replaced RedBox.
  void dismissRedbox(facebook::jsi::Runtime& /*rt*/) {}

 private:
  void report(
      facebook::jsi::Runtime& rt,
      std::string message,
      const facebook::jsi::Array& stack,
      double exceptionId,
      bool isFatal);

  facebook::react::JsErrorHandler::OnJsError onJsError_;
};

} // namespace rngtk
