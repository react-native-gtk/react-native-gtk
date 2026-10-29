#pragma once

#include "app/WindowState.h"

#include <rngtk/ComponentView.h>

#include <react/renderer/components/modal/ModalHostViewShadowNode.h>

#include <memory>

namespace rngtk {

// Shows a Modal, as iOS's RCTModalHostViewComponentView does: its React
// children go in a layer over the surface (showSurfaceLayer), laid out at the
// window's size, which the shadow node takes from the state. While visible,
// it shows once laid out at that size, with its animation, then sends
// onShow; once hidden, it sends onDismiss. Escape asks JavaScript to close
// it (onRequestClose), as Android's back button does. Its own view, which
// stays where React Native puts it, takes no input.
class ModalHostViewComponentView : public ComponentView,
                                   public WindowState::Observer {
 public:
  ModalHostViewComponentView(
      RngtkView* view,
      std::shared_ptr<const WindowState> windowState);
  ~ModalHostViewComponentView() override;

  void mountChild(RngtkView* child, int index) override;
  void unmountChild(RngtkView* child, int index) override;

  void windowStateChanged(const WindowState& state) override;

 protected:
  void updateState(
      const facebook::react::State::Shared& state,
      const facebook::react::State::Shared& oldState) override;
  void finalizeUpdates(UpdateMask updateMask) override;

 private:
  // Shows or hides the layer as the props, the layout and the view's place in
  // the window say.
  void updatePresentation();
  // Animates the layer to shown or hidden, or goes there at once when the
  // modal has no animation, or the desktop turns animations off.
  void transition(bool show);
  void finishTransition();
  // Draws the layer as shown by `progress`, from 0, hidden, to 1.
  void applyProgress();
  // Hides the layer at once, as when the view leaves the window.
  void dismiss();
  // Gives the shadow node the window's size, if it has another.
  void updateScreenSize();

  static gboolean
  onTransitionTick(GtkWidget* layer, GdkFrameClock* frameClock, gpointer self);
  static void onViewMapChanged(GtkWidget* view, gpointer self);
  static gboolean
  onEscape(GtkWidget* layer, GVariant* arguments, gpointer self);

  std::shared_ptr<const WindowState> windowState_;
  std::shared_ptr<const facebook::react::ModalHostViewShadowNode::ConcreteState>
      state_;
  // Holds the React children, over the surface while it shows.
  GtkWidget* layer_;
  // Whether the layer is over the surface, and whether it is going to show,
  // or to hide.
  bool layerShown_{false};
  bool showing_{false};
  // How much the layer shows, from 0 to 1, as its transition goes.
  double progress_{0};
  guint transitionTickId_{0};
  gint64 lastFrameTime_{0};
};

} // namespace rngtk
