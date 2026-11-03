#pragma once

// Components whose size GTK knows: where a GTK widget holds the view, as a
// toolbar view holds its content and its header bar, the size GTK allocates
// it, and where a view holds it, as a view holds a Switch, its native
// child's size. Every other view is sized by React Native's layout. Part of
// the host's public API, versioned with the platform.

#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <react/renderer/core/ConcreteState.h>
#include <react/renderer/core/LayoutConstraints.h>
#include <rngtk/View.h>

#include <atomic>
#include <memory>
#include <optional>

namespace rngtk {

// What GTK says of a view's size, which its component view reports.
struct SizedByGtkState {
  // Where a GTK widget holds the view: the size GTK allocated it, which it
  // takes whatever its style says, or only the width, with a height of 0,
  // where GTK sizes only that. None before GTK has.
  std::optional<facebook::react::Size> allocated;
  // Where a view holds it: its native child's natural size, as GTK measures
  // it there, with the style it has there.
  std::optional<facebook::react::Size> natural;

  bool operator==(const SizedByGtkState& other) const = default;
};

// Lays out a view GTK sizes: at the size GTK allocated it, where a GTK widget
// holds it, which also places it, as React Native lays a Modal out at the
// window's size; until GTK has, and where a view holds it, as its style says.
template <
    const char* concreteComponentName,
    typename ViewPropsT,
    typename ViewEventEmitterT>
class SizedByGtkShadowNode : public facebook::react::ConcreteViewShadowNode<
                                 concreteComponentName,
                                 ViewPropsT,
                                 ViewEventEmitterT,
                                 SizedByGtkState> {
  using Base = facebook::react::ConcreteViewShadowNode<
      concreteComponentName,
      ViewPropsT,
      ViewEventEmitterT,
      SizedByGtkState>;

 public:
  using Base::Base;
};

// A leaf GTK sizes, such as a Switch: where a view holds it, it measures as
// its native child, or, until GTK has measured that, as the size such a
// widget has out of any window, which the component sets on the main thread,
// the only one GTK widgets can be measured on, before surfaces start.
template <
    const char* concreteComponentName,
    typename ViewPropsT,
    typename ViewEventEmitterT>
class SizedByGtkLeafShadowNode : public SizedByGtkShadowNode<
                                     concreteComponentName,
                                     ViewPropsT,
                                     ViewEventEmitterT> {
  using Base = SizedByGtkShadowNode<
      concreteComponentName,
      ViewPropsT,
      ViewEventEmitterT>;

 public:
  using Base::Base;

  static facebook::react::ShadowNodeTraits BaseTraits() {
    auto traits = Base::BaseTraits();
    traits.set(facebook::react::ShadowNodeTraits::Trait::LeafYogaNode);
    traits.set(facebook::react::ShadowNodeTraits::Trait::MeasurableYogaNode);
    return traits;
  }

  static void setDefaultSize(facebook::react::Size size) {
    defaultSize_ = size;
  }

  facebook::react::Size measureContent(
      const facebook::react::LayoutContext& /*layoutContext*/,
      const facebook::react::LayoutConstraints& layoutConstraints)
      const override {
    return layoutConstraints.clamp(
        this->getStateData().natural.value_or(defaultSize_.load()));
  }

 private:
  // Set on the main thread, read on the JavaScript thread.
  static inline std::atomic<facebook::react::Size> defaultSize_;
};

// A view a GTK widget holds, which GTK gives its width, as a box gives its
// children theirs, and which React Native lays out at that width, so it is as
// tall as what it holds. As a slot's content does, it fills what GTK gives it
// across, and asks for what it holds down.
template <
    const char* concreteComponentName,
    typename ViewPropsT,
    typename ViewEventEmitterT>
class SizedByGtkWidthShadowNode : public SizedByGtkShadowNode<
                                      concreteComponentName,
                                      ViewPropsT,
                                      ViewEventEmitterT> {
  using Base = SizedByGtkShadowNode<
      concreteComponentName,
      ViewPropsT,
      ViewEventEmitterT>;

 public:
  using Base::Base;

  // Whatever its style says.
  void setWidth(facebook::react::Float width) const {
    this->ensureUnsealed();
    auto style = this->yogaNode_.style();
    style.setDimension(
        facebook::yoga::Dimension::Width,
        facebook::yoga::StyleSizeLength::points(width));
    this->yogaNode_.setStyle(style);
    this->yogaNode_.setDirty(true);
  }
};

template <typename ShadowNodeT>
class SizedByGtkWidthComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<ShadowNodeT> {
  using Base = facebook::react::ConcreteComponentDescriptor<ShadowNodeT>;

 public:
  using Base::Base;

  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    const auto& node = static_cast<const ShadowNodeT&>(shadowNode);
    if (const auto& allocated = node.getStateData().allocated) {
      node.setWidth(allocated->width);
    }
    Base::adopt(shadowNode);
  }
};

template <typename ShadowNodeT>
class SizedByGtkComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<ShadowNodeT> {
  using Base = facebook::react::ConcreteComponentDescriptor<ShadowNodeT>;

 public:
  using Base::Base;

  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    const auto& node = static_cast<const ShadowNodeT&>(shadowNode);
    if (const auto& allocated = node.getStateData().allocated) {
      // As ModalHostViewComponentDescriptor does: whatever its style says,
      // as GTK, not Yoga, places it.
      node.setSize(*allocated);
      node.setPositionType(YGPositionTypeAbsolute);
    }
    Base::adopt(shadowNode);
  }
};

// The component view's part: lets GTK size the view, and gives its shadow
// node, one of the above, what GTK says of its size. Where a GTK widget holds
// the view, it asks for its native child's size, or for none without one, and
// takes what the widget allocates it. Where a view holds it, it takes its
// frame, and reports its native child's size as GTK measures it there anew.
// It reports either as the surface settles, in the frame GTK gives it, so
// what React Native lays out then shows in that frame. Main thread only.
class SizedByGtk {
 public:
  // What GTK sizes where a GTK widget holds the view: its width and height,
  // or only its width (SizedByGtkWidthShadowNode).
  enum class Sizes { WidthAndHeight, Width };

  explicit SizedByGtk(RngtkView* view, Sizes sizes = Sizes::WidthAndHeight);
  ~SizedByGtk();

  SizedByGtk(const SizedByGtk&) = delete;
  SizedByGtk& operator=(const SizedByGtk&) = delete;

  // With each state the component view's updateState gets.
  void updateState(const facebook::react::State::Shared& state);

 private:
  void report();

  RngtkView* const view_;
  // What GTK said last.
  SizedByGtkState size_;
  std::shared_ptr<const facebook::react::ConcreteState<SizedByGtkState>> state_;
};

} // namespace rngtk
