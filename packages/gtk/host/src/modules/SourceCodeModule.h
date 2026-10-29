#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <memory>
#include <string>

namespace facebook::react {

using SourceCodeConstants = NativeSourceCodeSourceCodeConstants<std::string>;

template <>
struct Bridging<SourceCodeConstants>
    : NativeSourceCodeSourceCodeConstantsBridging<SourceCodeConstants> {};

} // namespace facebook::react

namespace rngtk {

// React Native's SourceCode module, in every build, as Android and iOS have
// it: the URL of the script the app runs, Metro's bundle URL or the bundle
// file's URI. React Native finds a bundle's assets next to it, and LogBox
// symbolicates stacks with it.
class SourceCodeModule
    : public facebook::react::NativeSourceCodeCxxSpec<SourceCodeModule> {
 public:
  SourceCodeModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      std::string scriptUrl)
      : NativeSourceCodeCxxSpec(std::move(jsInvoker)),
        scriptUrl_(std::move(scriptUrl)) {}

  facebook::react::SourceCodeConstants getConstants(
      facebook::jsi::Runtime& /*rt*/) {
    return facebook::react::SourceCodeConstants{.scriptURL = scriptUrl_};
  }

 private:
  std::string scriptUrl_;
};

} // namespace rngtk
