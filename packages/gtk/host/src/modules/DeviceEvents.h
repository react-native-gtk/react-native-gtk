#pragma once

#include <ReactCommon/CallInvoker.h>
#include <jsi/jsi.h>

#include <functional>
#include <memory>
#include <string>
#include <vector>

namespace rngtk {

// Adds an event's arguments, on the JavaScript thread.
using DeviceEventArgs = std::function<
    void(facebook::jsi::Runtime& rt, std::vector<facebook::jsi::Value>& args)>;

// Emits `eventName` to JavaScript's device event emitter, as
// TurboModule::emitDeviceEvent does, with the module's call invoker rather
// than the module: the network thread's work keeps the invoker, while the
// module goes with its instance on the JavaScript thread. Any thread.
inline void emitDeviceEvent(
    const std::shared_ptr<facebook::react::CallInvoker>& jsInvoker,
    std::string eventName,
    DeviceEventArgs argFactory) {
  using namespace facebook;
  jsInvoker->invokeAsync([eventName = std::move(eventName),
                          argFactory =
                              std::move(argFactory)](jsi::Runtime& rt) {
    jsi::Value emitter = rt.global().getProperty(rt, "__rctDeviceEventEmitter");
    if (emitter.isUndefined()) {
      return;
    }
    jsi::Object emitterObject = emitter.asObject(rt);
    std::vector<jsi::Value> args;
    args.emplace_back(jsi::String::createFromUtf8(rt, eventName));
    argFactory(rt, args);
    emitterObject.getPropertyAsFunction(rt, "emit")
        .callWithThis(
            rt,
            emitterObject,
            static_cast<const jsi::Value*>(args.data()),
            args.size());
  });
}

} // namespace rngtk
