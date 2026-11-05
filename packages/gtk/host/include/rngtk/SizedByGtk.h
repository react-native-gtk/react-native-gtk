#pragma once

// Components whose size GTK decides, as GTK sizes its own widgets. Where a view
// holds a component's GTK widget, as a view holds a Switch, GTK measures it:
// its natural width, and its height for the width it has. Where a GTK widget
// holds a component's view, as a toolbar view holds its content, the view is
// where GTK places it, as GTK allocates it along each axis its container fills
// it on, and as what it holds along the others. Every other view is sized by
// React Native's layout. Part of the host's public API, versioned with the
// platform.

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
  // Where a GTK widget holds the view, which takes it out of its parent's
  // layout: where GTK placed it, and what GTK allocated it along each axis its
  // container fills it on, as a widget aligned GTK_ALIGN_FILL is. Along the
  // others, none: what it holds sizes it, as React Native lays that out.
  struct Allocation {
    // Its top left corner, from its React parent's top left corner inside
    // its border, as an absolutely positioned view's left and top are.
    facebook::react::Point position;
    std::optional<facebook::react::Float> width;
    std::optional<facebook::react::Float> height;

    bool operator==(const Allocation& other) const = default;
  };
  // None before GTK has allocated it, and where a view holds it.
  std::optional<Allocation> allocated;
  // Where a view holds it: its native child's natural width, and its height
  // for the width the view has, as GTK measures it there, with the style it
  // has there.
  std::optional<facebook::react::Size> natural;

  bool operator==(const SizedByGtkState& other) const = default;
};

// Lays out a view GTK sizes. Where a GTK widget holds it, it is out of its
// parent's layout, where GTK places it, at what GTK allocated it along the
// axes its container fills it on, as React Native lays a Modal out at the
// window's size, and as what it holds along the others. Where a view holds
// it, it is as tall as GTK measures its native child for its width, which its
// style or its parent gives it, while React Native still lays out its
// children, which GTK places, as a list's rows. Until GTK has said, it is as
// its style says.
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

  // Takes what GTK says of its size, whatever its style says: the descriptor
  // calls it as it adopts the node.
  void applySizeFromGtk() const {
    const auto& size = this->getStateData();
    if (size.allocated) {
      this->ensureUnsealed();
      auto style = this->yogaNode_.style();
      style.setPositionType(facebook::yoga::PositionType::Absolute);
      // Yoga adds the margin to the position, which GTK's already has.
      style.setPosition(
          facebook::yoga::Edge::Left,
          facebook::yoga::StyleLength::points(
              size.allocated->position.x -
              pointsOf(style.margin(facebook::yoga::Edge::Left))));
      style.setPosition(
          facebook::yoga::Edge::Top,
          facebook::yoga::StyleLength::points(
              size.allocated->position.y -
              pointsOf(style.margin(facebook::yoga::Edge::Top))));
      setDimension(
          style, facebook::yoga::Dimension::Width, size.allocated->width);
      setDimension(
          style, facebook::yoga::Dimension::Height, size.allocated->height);
      this->yogaNode_.setStyle(style);
      this->yogaNode_.setDirty(true);
    } else if (
        size.natural &&
        !this->getTraits().check(
            facebook::react::ShadowNodeTraits::Trait::LeafYogaNode)) {
      // A leaf measures as it instead.
      this->ensureUnsealed();
      auto style = this->yogaNode_.style();
      setDimension(
          style, facebook::yoga::Dimension::Height, size.natural->height);
      this->yogaNode_.setStyle(style);
      this->yogaNode_.setDirty(true);
    }
  }

 private:
  static facebook::react::Float pointsOf(facebook::yoga::StyleLength length) {
    return length.isPoints() ? length.resolve(0).unwrap() : 0;
  }

  static void setDimension(
      facebook::yoga::Style& style,
      facebook::yoga::Dimension dimension,
      std::optional<facebook::react::Float> size) {
    if (size) {
      style.setDimension(
          dimension, facebook::yoga::StyleSizeLength::points(*size));
    }
  }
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

// The state of a view GTK sizes, which knows its family of shadow nodes, so
// the host can commit what GTK says of many views at once.
class SizedByGtkConcreteState final
    : public facebook::react::ConcreteState<SizedByGtkState> {
 public:
  using ConcreteState::ConcreteState;

  facebook::react::ShadowNodeFamily::Shared family() const {
    return family_.lock();
  }
};

template <typename ShadowNodeT>
class SizedByGtkComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<ShadowNodeT> {
  using Base = facebook::react::ConcreteComponentDescriptor<ShadowNodeT>;

 public:
  using Base::Base;

  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    static_cast<const ShadowNodeT&>(shadowNode).applySizeFromGtk();
    Base::adopt(shadowNode);
  }

  // As ConcreteComponentDescriptor's, of SizedByGtkConcreteState.
  facebook::react::State::Shared createInitialState(
      const facebook::react::Props::Shared& props,
      const facebook::react::ShadowNodeFamily::Shared& family) const override {
    return std::make_shared<const SizedByGtkConcreteState>(
        std::make_shared<const SizedByGtkState>(
            ShadowNodeT::initialStateData(props, family, *this)),
        family);
  }

  facebook::react::State::Shared createState(
      const facebook::react::ShadowNodeFamily& family,
      const facebook::react::StateData::Shared& data) const override {
    return std::make_shared<const SizedByGtkConcreteState>(
        std::static_pointer_cast<const SizedByGtkState>(data),
        *family.getMostRecentState());
  }
};

// The component view's part: lets GTK size the view, and gives its shadow
// node, one of the above, what GTK says of its size. Where a GTK widget holds
// the view, it asks for its native child's size; without one, along each axis
// its container fills it on, for none, and along the others, for its frame's
// size, which what it holds gave it. It takes what the widget allocates it.
// Where a view holds it, it takes its frame, and reports its native child's
// size as GTK measures it there anew. It reports either as the surface
// settles, in the frame GTK gives it, so what React Native lays out then shows
// in that frame. Main thread only.
class SizedByGtk {
 public:
  explicit SizedByGtk(RngtkView* view);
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
  std::shared_ptr<const SizedByGtkConcreteState> state_;
};

} // namespace rngtk
