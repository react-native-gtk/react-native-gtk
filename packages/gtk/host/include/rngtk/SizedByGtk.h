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

// Gives a view's Yoga style what GTK says of its size: where a GTK widget holds
// the view, or the component's widget in its place, the view is out of its
// parent's layout, where GTK placed it, at what GTK allocated it along the axes
// it says; where a view holds it, unless the view measures as its native child
// (`measuresAsNativeChild`), it is as tall as GTK measures that. Returns
// whether it changed the style.
inline bool applySizedByGtk(
    facebook::yoga::Style& style,
    const SizedByGtkState& size,
    bool measuresAsNativeChild) {
  const auto points = [](facebook::yoga::StyleLength length) {
    return length.isPoints() ? length.resolve(0).unwrap() : 0;
  };
  const auto setDimension = [&style](
                                facebook::yoga::Dimension dimension,
                                std::optional<facebook::react::Float> value) {
    if (value) {
      style.setDimension(
          dimension, facebook::yoga::StyleSizeLength::points(*value));
    }
  };
  if (size.allocated) {
    style.setPositionType(facebook::yoga::PositionType::Absolute);
    // Yoga adds the margin to the position, which GTK's already has.
    style.setPosition(
        facebook::yoga::Edge::Left,
        facebook::yoga::StyleLength::points(
            size.allocated->position.x -
            points(style.margin(facebook::yoga::Edge::Left))));
    style.setPosition(
        facebook::yoga::Edge::Top,
        facebook::yoga::StyleLength::points(
            size.allocated->position.y -
            points(style.margin(facebook::yoga::Edge::Top))));
    setDimension(facebook::yoga::Dimension::Width, size.allocated->width);
    setDimension(facebook::yoga::Dimension::Height, size.allocated->height);
    return true;
  }
  if (size.natural && !measuresAsNativeChild) {
    setDimension(facebook::yoga::Dimension::Height, size.natural->height);
    return true;
  }
  return false;
}

// Lays out a view GTK sizes, as applySizedByGtk says. Until GTK has said, it
// is as its style says.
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
  // calls it as it adopts the node. A leaf measures as its native child.
  void applySizeFromGtk() const {
    this->ensureUnsealed();
    auto style = this->yogaNode_.style();
    if (applySizedByGtk(
            style,
            this->getStateData(),
            this->getTraits().check(
                facebook::react::ShadowNodeTraits::Trait::LeafYogaNode))) {
      this->yogaNode_.setStyle(style);
      this->yogaNode_.setDirty(true);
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

// What GTK said, in a state's data: the data itself, or a part of a
// component's own, its `sizedByGtk`, as an entry's is (EntryState).
inline const SizedByGtkState& sizedByGtkOf(const SizedByGtkState& data) {
  return data;
}

template <typename DataT>
const SizedByGtkState& sizedByGtkOf(const DataT& data) {
  return data.sizedByGtk;
}

// `data` with `size` in place of what GTK said.
inline SizedByGtkState withSizedByGtk(
    const SizedByGtkState& /*data*/,
    const SizedByGtkState& size) {
  return size;
}

template <typename DataT>
DataT withSizedByGtk(DataT data, const SizedByGtkState& size) {
  data.sizedByGtk = size;
  return data;
}

// What SizedByGtk asks of the state of a view GTK sizes, whatever its data.
class SizedByGtkStateAccess {
 public:
  virtual ~SizedByGtkStateAccess() = default;

  // Its family of shadow nodes, so the host can commit what GTK says of many
  // views at once; null once none exists.
  virtual facebook::react::ShadowNodeFamily::Shared family() const = 0;
  virtual const SizedByGtkState& sizedByGtk() const = 0;
  // Its data, with `size` in place of what GTK said.
  virtual facebook::react::StateData::Shared withSizedByGtk(
      const SizedByGtkState& size) const = 0;
};

// The state of a view GTK sizes, with data that is or holds what GTK said.
// Its component's descriptor makes it (makeSizedByGtkState).
template <typename DataT>
class SizedByGtkConcreteState final
    : public facebook::react::ConcreteState<DataT>,
      public SizedByGtkStateAccess {
 public:
  using facebook::react::ConcreteState<DataT>::ConcreteState;

  facebook::react::ShadowNodeFamily::Shared family() const override {
    return this->family_.lock();
  }

  const SizedByGtkState& sizedByGtk() const override {
    return sizedByGtkOf(this->getData());
  }

  facebook::react::StateData::Shared withSizedByGtk(
      const SizedByGtkState& size) const override {
    return std::make_shared<const DataT>(
        rngtk::withSizedByGtk(this->getData(), size));
  }
};

// What a descriptor's createInitialState and createState return, as
// ConcreteComponentDescriptor's do, for a component GTK sizes.
template <typename DataT>
facebook::react::State::Shared makeSizedByGtkInitialState(
    DataT data,
    const facebook::react::ShadowNodeFamily::Shared& family) {
  return std::make_shared<const SizedByGtkConcreteState<DataT>>(
      std::make_shared<const DataT>(std::move(data)), family);
}

template <typename DataT>
facebook::react::State::Shared makeSizedByGtkState(
    const facebook::react::ShadowNodeFamily& family,
    const facebook::react::StateData::Shared& data) {
  return std::make_shared<const SizedByGtkConcreteState<DataT>>(
      std::static_pointer_cast<const DataT>(data),
      *family.getMostRecentState());
}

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

  facebook::react::State::Shared createInitialState(
      const facebook::react::Props::Shared& props,
      const facebook::react::ShadowNodeFamily::Shared& family) const override {
    return makeSizedByGtkInitialState(
        ShadowNodeT::initialStateData(props, family, *this), family);
  }

  facebook::react::State::Shared createState(
      const facebook::react::ShadowNodeFamily& family,
      const facebook::react::StateData::Shared& data) const override {
    return makeSizedByGtkState<SizedByGtkState>(family, data);
  }
};

// The component view's part: lets GTK size the view, and gives its shadow
// node what GTK says of its size. Where a GTK widget holds the view, it asks
// for its native child's size; without one, along each axis its container
// fills it on, for none, and along the others, for its frame's size, which
// what it holds gave it. It takes what the widget allocates it, where the
// widget places it. A component a container holds in its view's place
// (containerChild) is where GTK places that widget, at its size. Where a view
// holds it, it takes its frame, and reports its native child's size as GTK
// measures it there anew. It reports as the surface settles, in the frame GTK
// gives it, so what React Native lays out then shows in that frame. Main
// thread only.
class SizedByGtk {
 public:
  explicit SizedByGtk(RngtkView* view);
  ~SizedByGtk();

  SizedByGtk(const SizedByGtk&) = delete;
  SizedByGtk& operator=(const SizedByGtk&) = delete;

  // The widget a container holds in the view's place, which the component
  // returns as its containerChild, or null for the view.
  void setContainerChild(GtkWidget* widget);

  // With each state the component view's updateState gets: one its
  // descriptor made with makeSizedByGtkState.
  void updateState(const facebook::react::State::Shared& state);

 private:
  void report();

  RngtkView* const view_;
  // What GTK said last.
  SizedByGtkState size_;
  std::shared_ptr<const SizedByGtkStateAccess> state_;
};

} // namespace rngtk
