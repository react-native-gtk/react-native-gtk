#pragma once

#include <react/renderer/components/iostextinput/TextInputProps.h>
#include <react/renderer/components/textinput/BaseTextInputShadowNode.h>
#include <react/renderer/components/textinput/TextInputEventEmitter.h>
#include <react/renderer/components/textinput/TextInputState.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <react/renderer/textlayoutmanager/TextLayoutManager.h>

#include <atomic>
#include <memory>

namespace rngtk {

// A TextInput whose widget is one of GTK's entries. It is what TextInput's
// shadow node is, except for its size: as an entry's is, the same whatever its
// text, which the component sets on the main thread, the only one GTK widgets
// can be measured on, before surfaces start.
template <const char* concreteComponentName>
class EntryShadowNode final : public facebook::react::BaseTextInputShadowNode<
                                  concreteComponentName,
                                  facebook::react::TextInputProps,
                                  facebook::react::TextInputEventEmitter,
                                  facebook::react::TextInputState> {
  using Base = facebook::react::BaseTextInputShadowNode<
      concreteComponentName,
      facebook::react::TextInputProps,
      facebook::react::TextInputEventEmitter,
      facebook::react::TextInputState>;

 public:
  using Base::Base;

  static void setNaturalSize(facebook::react::Size size) {
    naturalSize_ = size;
  }

 protected:
  facebook::react::Size measureContent(
      const facebook::react::LayoutContext& /*layoutContext*/,
      const facebook::react::LayoutConstraints& layoutConstraints)
      const override {
    return layoutConstraints.clamp(naturalSize_.load());
  }

 private:
  // Set on the main thread, read on the JavaScript thread.
  static inline std::atomic<facebook::react::Size> naturalSize_;
};

// As iOS's TextInputComponentDescriptor.
template <const char* concreteComponentName>
class EntryComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<
          EntryShadowNode<concreteComponentName>> {
  using Base = facebook::react::ConcreteComponentDescriptor<
      EntryShadowNode<concreteComponentName>>;

 public:
  explicit EntryComponentDescriptor(
      const facebook::react::ComponentDescriptorParameters& parameters)
      : Base(parameters),
        textLayoutManager_(
            std::make_shared<facebook::react::TextLayoutManager>(
                this->contextContainer_)) {}

 protected:
  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    Base::adopt(shadowNode);
    static_cast<EntryShadowNode<concreteComponentName>&>(shadowNode)
        .setTextLayoutManager(textLayoutManager_);
  }

 private:
  const std::shared_ptr<const facebook::react::TextLayoutManager>
      textLayoutManager_;
};

inline constexpr char EntryComponentName[] = "GtkEntry";
inline constexpr char SearchEntryComponentName[] = "GtkSearchEntry";
inline constexpr char PasswordEntryComponentName[] = "GtkPasswordEntry";

} // namespace rngtk
