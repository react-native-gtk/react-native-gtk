#pragma once

// Components whose size GTK decides, as GTK sizes its own widgets. Where a view
// holds a component's GTK widget, as a view holds a Switch, GTK measures it:
// its natural width, and its height for the width it has. Where a GTK widget
// holds a component's view, as a toolbar view holds its content, the view is
// where GTK places it, as GTK allocates it along each axis its container fills
// it on, and as what it holds along the others. Every other view is sized by
// React Native's layout. Part of the host's public API, versioned with the
// platform.

#include <React/RendererCore.h>
#include <React/View.h>
#include <gtk/gtk.h>
#include <rngtk/View.h>

#include <atomic>
#include <memory>
#include <optional>
#include <utility>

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

// Lays out a view GTK sizes. `BaseShadowNodeT` is the component's shadow node
// as it would be otherwise, such as a ConcreteViewShadowNode or TextInput's,
// with state data that is or holds what GTK said (sizedByGtkOf). Where a GTK
// widget holds the view, or the component's widget in its place, the view is
// out of its parent's layout, where GTK placed it, at what GTK allocated it
// along the axes it says. Where a view holds it, a leaf (LeafYogaNode)
// measures as its native child, unless its style sizes it, and so is a view
// `sizedAsNativeChild`, whose children GTK widgets hold out of its layout, as
// a menu button holds its popover's content; anything else is as tall as GTK
// measures that. Until GTK has said, it is as its style says, and a leaf, or
// a view sized as its native child, is the size its component sets
// (setDefaultSize), or nothing.
template <typename BaseShadowNodeT, bool sizedAsNativeChild = false>
class SizedByGtkNode : public BaseShadowNodeT {
 public:
  using BaseShadowNodeT::BaseShadowNodeT;

  // What the component's leaves measure as until GTK has measured their
  // native children: the size such a widget has out of any window
  // (naturalSizeOutOfWindow), which the component sets on the main thread,
  // the only one GTK widgets can be measured on, before surfaces start.
  static void setDefaultSize(facebook::react::Size size) {
    defaultSize_ = size;
  }

  // Takes what GTK says of its size, whatever its style says: its
  // descriptor calls it as it adopts the node.
  void applySizeFromGtk() const {
    this->ensureUnsealed();
    const auto& size = sizedByGtkOf(this->getStateData());
    auto style = this->yogaNode_.style();
    const auto setDimension = [&style](
                                  facebook::yoga::Dimension dimension,
                                  std::optional<facebook::react::Float> value) {
      if (value) {
        style.setDimension(
            dimension, facebook::yoga::StyleSizeLength::points(*value));
      }
    };
    if (size.allocated) {
      // Yoga adds the margin to the position, which GTK's already has.
      const auto position = [&style](
                                facebook::yoga::Edge edge,
                                facebook::react::Float value) {
        auto margin = style.margin(edge);
        style.setPosition(
            edge,
            facebook::yoga::StyleLength::points(
                value - (margin.isPoints() ? margin.resolve(0).unwrap() : 0)));
      };
      style.setPositionType(facebook::yoga::PositionType::Absolute);
      position(facebook::yoga::Edge::Left, size.allocated->position.x);
      position(facebook::yoga::Edge::Top, size.allocated->position.y);
      setDimension(facebook::yoga::Dimension::Width, size.allocated->width);
      setDimension(facebook::yoga::Dimension::Height, size.allocated->height);
    } else if constexpr (sizedAsNativeChild) {
      // Along each axis its props' style leaves to it, as a leaf measures.
      const auto natural = size.natural.value_or(defaultSize_.load());
      const auto& propsStyle = this->getConcreteProps().yogaStyle;
      for (const auto [dimension, value] :
           {std::pair{facebook::yoga::Dimension::Width, natural.width},
            std::pair{facebook::yoga::Dimension::Height, natural.height}}) {
        const auto styled = propsStyle.dimension(dimension);
        if (!styled.isPoints() && !styled.isPercent()) {
          setDimension(dimension, value);
        }
      }
    } else if (
        size.natural &&
        !this->getTraits().check(
            facebook::react::ShadowNodeTraits::Trait::LeafYogaNode)) {
      setDimension(facebook::yoga::Dimension::Height, size.natural->height);
    } else {
      return;
    }
    this->yogaNode_.setStyle(style);
    this->yogaNode_.setDirty(true);
  }

 protected:
  // A leaf's, which Yoga measures.
  facebook::react::Size measureContent(
      const facebook::react::LayoutContext& /*layoutContext*/,
      const facebook::react::LayoutConstraints& layoutConstraints)
      const override {
    return layoutConstraints.clamp(sizedByGtkOf(this->getStateData())
                                       .natural.value_or(defaultSize_.load()));
  }

 private:
  // Set on the main thread, read on the JavaScript thread.
  static inline std::atomic<facebook::react::Size> defaultSize_;
};

// A view GTK sizes, which holds what React Native lays out, such as a slot or
// a list box.
template <
    const char* concreteComponentName,
    typename ViewPropsT,
    typename ViewEventEmitterT>
using SizedByGtkShadowNode =
    SizedByGtkNode<facebook::react::ConcreteViewShadowNode<
        concreteComponentName,
        ViewPropsT,
        ViewEventEmitterT,
        SizedByGtkState>>;

// A leaf GTK sizes, such as a Switch, which measures as its native child.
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
};

// A view GTK sizes as its native child, as a leaf, whose React children are
// slots GTK widgets hold out of its layout, as a menu button holds its
// popover's content: Yoga lays them out, which a leaf's children it does not.
template <
    const char* concreteComponentName,
    typename ViewPropsT,
    typename ViewEventEmitterT>
using SizedByGtkLeafWithSlotsShadowNode = SizedByGtkNode<
    facebook::react::ConcreteViewShadowNode<
        concreteComponentName,
        ViewPropsT,
        ViewEventEmitterT,
        SizedByGtkState>,
    /*sizedAsNativeChild=*/true>;

// The natural size of `widget`, a new floating widget, out of any window, as
// gtk_widget_get_preferred_size measures it, which a component's leaves take
// until GTK has measured their own (setDefaultSize). Frees the widget. Main
// thread only.
facebook::react::Size naturalSizeOutOfWindow(GtkWidget* widget);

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

// The state of a view GTK sizes, with data that is or holds what GTK said,
// which its descriptor (SizedByGtkComponentDescriptor) makes.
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

// The descriptor of a component GTK sizes, whose shadow node is a
// SizedByGtkNode: it makes the states SizedByGtk reports into, and has the
// node take what GTK said as it adopts it.
template <typename ShadowNodeT>
class SizedByGtkComponentDescriptor
    : public facebook::react::ConcreteComponentDescriptor<ShadowNodeT> {
  using Base = facebook::react::ConcreteComponentDescriptor<ShadowNodeT>;
  using Data = typename ShadowNodeT::ConcreteStateData;

 public:
  using Base::Base;

  facebook::react::State::Shared createInitialState(
      const facebook::react::Props::Shared& props,
      const facebook::react::ShadowNodeFamily::Shared& family) const override {
    return std::make_shared<const SizedByGtkConcreteState<Data>>(
        std::make_shared<const Data>(
            ShadowNodeT::initialStateData(props, family, *this)),
        family);
  }

  facebook::react::State::Shared createState(
      const facebook::react::ShadowNodeFamily& family,
      const facebook::react::StateData::Shared& data) const override {
    return std::make_shared<const SizedByGtkConcreteState<Data>>(
        std::static_pointer_cast<const Data>(data),
        *family.getMostRecentState());
  }

 protected:
  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    static_cast<const ShadowNodeT&>(shadowNode).applySizeFromGtk();
    Base::adopt(shadowNode);
  }
};

// The component view's part: lets GTK size the view, and gives its shadow
// node what GTK says of its size. Where a GTK widget holds the view, it asks
// for its native child's size; without one, along each axis its container
// fills it on, for none, and along the others, for its frame's size, which
// what it holds gave it. It takes what the widget allocates it, where the
// widget places it. A component a container holds in its view's place
// (setContainerChild) is where GTK places that widget, at its size. Where a
// view holds it, it takes its frame, and reports its native child's size as
// GTK measures it there anew. It reports as the surface settles, in the frame
// GTK gives it, so what React Native lays out then shows in that frame. Main
// thread only.
class SizedByGtk {
 public:
  explicit SizedByGtk(RngtkView* view);
  ~SizedByGtk();

  SizedByGtk(const SizedByGtk&) = delete;
  SizedByGtk& operator=(const SizedByGtk&) = delete;

  // The widget a container holds in the view's place, for a component that
  // must be the container's own child, as a list box's rows must be: such a
  // component shows itself in that widget alone, and its view stays out of
  // GTK's tree. Containers find it with containerChildOf. Null, as at first,
  // for the view.
  void setContainerChild(GtkWidget* widget);

  // With each state the component view's updateState gets: one its
  // descriptor made.
  void updateState(const facebook::react::State::Shared& state);

 private:
  void report();

  RngtkView* const view_;
  // What GTK said last.
  SizedByGtkState size_;
  std::shared_ptr<const SizedByGtkStateAccess> state_;
};

} // namespace rngtk
