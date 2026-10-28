#pragma once

// Components whose views GTK sizes, as a toolbar view sizes its content, and
// as a header bar takes the size it asks GTK for. Part of the host's public
// API, versioned with the platform.

#include <react/renderer/components/view/ConcreteViewShadowNode.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>
#include <react/renderer/core/ConcreteState.h>
#include <rngtk/View.h>

#include <memory>
#include <optional>

namespace rngtk {

// The size GTK allocated a view, which its component view reports, or none
// before GTK has allocated it.
struct SizedByGtkState {
  std::optional<facebook::react::Size> size;
};

// Lays out a view GTK sizes at the size GTK gave it, which its state holds:
// neither more nor less, whatever its style says. Until GTK has, it is laid
// out as its style says.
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

  void adjustLayoutWithState() const {
    const auto& size = this->getStateData().size;
    if (!size) {
      return;
    }
    this->ensureUnsealed();
    auto style = this->yogaNode_.style();
    style.setDimension(
        facebook::yoga::Dimension::Width,
        facebook::yoga::StyleSizeLength::points(size->width));
    style.setDimension(
        facebook::yoga::Dimension::Height,
        facebook::yoga::StyleSizeLength::points(size->height));
    // A positive flex would make its flex basis 0 rather than that size.
    style.setFlex(facebook::yoga::FloatOptional{});
    style.setFlexGrow(facebook::yoga::FloatOptional{0});
    style.setFlexShrink(facebook::yoga::FloatOptional{0});
    this->yogaNode_.setStyle(style);
    this->yogaNode_.setDirty(true);
  }
};

template <typename ShadowNodeT>
class SizedByGtkComponentDescriptor final
    : public facebook::react::ConcreteComponentDescriptor<ShadowNodeT> {
  using Base = facebook::react::ConcreteComponentDescriptor<ShadowNodeT>;

 public:
  using Base::Base;

  void adopt(facebook::react::ShadowNode& shadowNode) const override {
    static_cast<const ShadowNodeT&>(shadowNode).adjustLayoutWithState();
    Base::adopt(shadowNode);
  }
};

// The component view's part: lets GTK size the view, and reports each size
// GTK allocates it to its shadow node, a SizedByGtkShadowNode, which lays it
// out at that size. In a GTK widget, the view asks for the size of its native
// child, which GTK measures where it is, with the style it has there, or for
// none without one; it takes what the widget allocates it, as a surface's
// root does. Main thread only.
class SizedByGtk {
 public:
  explicit SizedByGtk(RngtkView* view);
  ~SizedByGtk();

  SizedByGtk(const SizedByGtk&) = delete;
  SizedByGtk& operator=(const SizedByGtk&) = delete;

  // With each state the component view's updateState gets.
  void updateState(const facebook::react::State::Shared& state);

 private:
  void reportSize();

  RngtkView* const view_;
  // What GTK allocated the view last, or none yet.
  std::optional<facebook::react::Size> size_;
  std::shared_ptr<const facebook::react::ConcreteState<SizedByGtkState>> state_;
};

} // namespace rngtk
