#include "modules/ExceptionsManagerModule.h"

#include <optional>
#include <vector>

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

namespace {

std::optional<std::string>
optionalString(jsi::Runtime& rt, const jsi::Object& object, const char* name) {
  auto value = object.getProperty(rt, name);
  if (!value.isString()) {
    return std::nullopt;
  }
  return value.getString(rt).utf8(rt);
}

std::optional<int>
optionalInt(jsi::Runtime& rt, const jsi::Object& object, const char* name) {
  auto value = object.getProperty(rt, name);
  if (!value.isNumber()) {
    return std::nullopt;
  }
  return static_cast<int>(value.getNumber());
}

// The frames of a stack, as JavaScript's ExceptionsManager gives them.
std::vector<JsErrorHandler::ProcessedError::StackFrame> stackFrames(
    jsi::Runtime& rt,
    const jsi::Array& stack) {
  std::vector<JsErrorHandler::ProcessedError::StackFrame> frames;
  for (size_t i = 0; i < stack.size(rt); i++) {
    auto frame = stack.getValueAtIndex(rt, i).asObject(rt);
    frames.push_back(
        JsErrorHandler::ProcessedError::StackFrame{
            .file = optionalString(rt, frame, "file"),
            .methodName = optionalString(rt, frame, "methodName").value_or(""),
            .lineNumber = optionalInt(rt, frame, "lineNumber"),
            .column = optionalInt(rt, frame, "column")});
  }
  return frames;
}

} // namespace

ExceptionsManagerModule::ExceptionsManagerModule(
    std::shared_ptr<CallInvoker> jsInvoker,
    JsErrorHandler::OnJsError onJsError)
    : NativeExceptionsManagerCxxSpec(std::move(jsInvoker)),
      onJsError_(std::move(onJsError)) {}

void ExceptionsManagerModule::reportFatalException(
    jsi::Runtime& rt,
    std::string message,
    jsi::Array stack,
    double exceptionId) {
  report(rt, std::move(message), stack, exceptionId, true);
}

void ExceptionsManagerModule::reportSoftException(
    jsi::Runtime& rt,
    std::string message,
    jsi::Array stack,
    double exceptionId) {
  report(rt, std::move(message), stack, exceptionId, false);
}

void ExceptionsManagerModule::reportException(
    jsi::Runtime& rt,
    jsi::Object data) {
  auto extraData = data.getProperty(rt, "extraData");
  onJsError_(
      rt,
      JsErrorHandler::ProcessedError{
          .message = optionalString(rt, data, "message").value_or(""),
          .originalMessage = optionalString(rt, data, "originalMessage"),
          .name = optionalString(rt, data, "name"),
          .componentStack = optionalString(rt, data, "componentStack"),
          .stack = stackFrames(
              rt, data.getPropertyAsObject(rt, "stack").asArray(rt)),
          .id = optionalInt(rt, data, "id").value_or(0),
          .isFatal = data.getProperty(rt, "isFatal").getBool(),
          .extraData = extraData.isObject() ? extraData.getObject(rt)
                                            : jsi::Object(rt)});
}

void ExceptionsManagerModule::report(
    jsi::Runtime& rt,
    std::string message,
    const jsi::Array& stack,
    double exceptionId,
    bool isFatal) {
  onJsError_(
      rt,
      JsErrorHandler::ProcessedError{
          .message = std::move(message),
          .originalMessage = std::nullopt,
          .name = std::nullopt,
          .componentStack = std::nullopt,
          .stack = stackFrames(rt, stack),
          .id = static_cast<int>(exceptionId),
          .isFatal = isFatal,
          .extraData = jsi::Object(rt)});
}

} // namespace rngtk
