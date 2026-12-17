#include "mounting/ViewWidget.h"

#include "mounting/ViewWidgetPrivate.h"

#include <glog/logging.h>
#include <rngtk/ComponentView.h>

#include <algorithm>
#include <cmath>
#include <iterator>
#include <memory>
#include <utility>
#include <vector>

struct RngtkViewPrivate {
  // GObject does not run C++ constructors, so the C++ state is allocated in
  // init and freed in finalize.
  rngtk::ViewState* state;
};

G_DEFINE_TYPE_WITH_PRIVATE(RngtkView, rngtk_view, GTK_TYPE_WIDGET)

namespace rngtk {

namespace {

#ifdef RNGTK_DEV
// How many views are placing their children, one inside another. Main thread
// only.
int allocationDepth = 0;
#endif

// Allocates `child` `width` by `height`, or its minimum size where that is
// larger, as GTK allows no less. GTK's containers measure each child before
// they allocate it, which GTK requires, and so does this.
void allocateChild(
    GtkWidget* child,
    int width,
    int height,
    int baseline,
    GskTransform* transform) {
  const auto minimum = [child](GtkOrientation orientation, int forSize) {
    int size = 0;
    gtk_widget_measure(
        child, orientation, forSize, &size, nullptr, nullptr, nullptr);
    return size;
  };
  if (gtk_widget_get_request_mode(child) == GTK_SIZE_REQUEST_WIDTH_FOR_HEIGHT) {
    height = std::max(height, minimum(GTK_ORIENTATION_VERTICAL, -1));
    width = std::max(width, minimum(GTK_ORIENTATION_HORIZONTAL, height));
  } else {
    width = std::max(width, minimum(GTK_ORIENTATION_HORIZONTAL, -1));
    height = std::max(height, minimum(GTK_ORIENTATION_VERTICAL, width));
  }
  gtk_widget_allocate(child, width, height, baseline, transform);
}

} // namespace

ViewState* stateOf(gpointer view) {
  return static_cast<RngtkViewPrivate*>(
             rngtk_view_get_instance_private(RNGTK_VIEW(view)))
      ->state;
}

bool isInNativeWidget(GtkWidget* widget) {
  GtkWidget* parent = gtk_widget_get_parent(widget);
  return parent != nullptr && !RNGTK_IS_VIEW(parent) &&
      !stateOf(widget)->isSurfaceRoot;
}

bool isSizedByGtk(GtkWidget* widget) {
  return stateOf(widget)->onSizedByGtk && isInNativeWidget(widget);
}

bool isFilled(GtkWidget* widget, GtkOrientation orientation) {
  if (orientation == GTK_ORIENTATION_HORIZONTAL) {
    // Which GTK gives as GTK_ALIGN_FILL for either.
    return gtk_widget_get_halign(widget) == GTK_ALIGN_FILL;
  }
  const GtkAlign valign = gtk_widget_get_valign(widget);
  return valign == GTK_ALIGN_FILL || valign == GTK_ALIGN_BASELINE_FILL;
}

facebook::react::Size naturalSize(GtkWidget* child, int width) {
  int minimumWidth = 0;
  int naturalWidth = 0;
  gtk_widget_measure(
      child,
      GTK_ORIENTATION_HORIZONTAL,
      -1,
      &minimumWidth,
      &naturalWidth,
      nullptr,
      nullptr);
  int height = 0;
  gtk_widget_measure(
      child,
      GTK_ORIENTATION_VERTICAL,
      std::max(width, minimumWidth),
      nullptr,
      &height,
      nullptr,
      nullptr);
  return {
      .width = static_cast<facebook::react::Float>(naturalWidth),
      .height = static_cast<facebook::react::Float>(height)};
}

void placeChildren(GtkWidget* widget, int width, int height) {
#ifdef RNGTK_DEV
  ++allocationDepth;
#endif
  const auto* state = stateOf(widget);
  if (state->nativeChild != nullptr) {
    const auto& insets = state->nativeChildInsets;
    graphene_point_t origin{
        static_cast<float>(insets.left), static_cast<float>(insets.top)};
    allocateChild(
        state->nativeChild,
        std::max(0, width - static_cast<int>(insets.left + insets.right)),
        std::max(0, height - static_cast<int>(insets.top + insets.bottom)),
        state->nativeChildBaseline,
        gsk_transform_translate(nullptr, &origin));
  }

  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    if (!RNGTK_IS_VIEW(child)) {
      continue;
    }
    const auto* childState = stateOf(child);
    const auto& frame = childState->frame;
    // A transform keeps fractional positions, which an allocation rounds.
    const graphene_point_t origin{
        static_cast<float>(frame.origin.x), static_cast<float>(frame.origin.y)};
    GskTransform* transform = gsk_transform_transform(
        gsk_transform_translate(nullptr, &origin), childState->transform);
    allocateChild(
        child,
        static_cast<int>(std::ceil(frame.size.width)),
        static_cast<int>(std::ceil(frame.size.height)),
        -1,
        transform);
  }
  for (const auto& layer : state->layers) {
    allocateChild(layer.widget, width, height, -1, nullptr);
  }
  // A popover a component shows from the view, such as a context menu,
  // follows it, as GTK's widgets present theirs as they are allocated.
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    if (GTK_IS_POPOVER(child)) {
      gtk_popover_present(GTK_POPOVER(child));
    }
  }
#ifdef RNGTK_DEV
  --allocationDepth;
#endif
}

RngtkView* viewOfWidget(GtkWidget* widget) {
  for (; widget != nullptr; widget = gtk_widget_get_parent(widget)) {
    if (RNGTK_IS_VIEW(widget)) {
      return RNGTK_VIEW(widget);
    }
  }
  return nullptr;
}

RngtkView* surfaceRootOf(GtkWidget* widget) {
  // The outermost view on the way, which a GTK widget may hold outside the
  // surface's widgets, as a dialog holds its content.
  RngtkView* outermost = nullptr;
  for (; widget != nullptr; widget = gtk_widget_get_parent(widget)) {
    if (!RNGTK_IS_VIEW(widget)) {
      continue;
    }
    if (stateOf(widget)->isSurfaceRoot) {
      return RNGTK_VIEW(widget);
    }
    outermost = RNGTK_VIEW(widget);
  }
  // Then its surface is its React parent's.
  RngtkView* parent =
      outermost != nullptr ? stateOf(outermost)->reactParent : nullptr;
  return parent != nullptr ? surfaceRootOf(GTK_WIDGET(parent)) : nullptr;
}

} // namespace rngtk

using namespace rngtk;

namespace {

// Shows `child` to assistive technologies, or hides it from them, with its
// descendants: hidden when its props say so, or when a layer covers it. GTK
// shows each widget it maps, so this runs again whenever `child` maps.
void updateAccessibilityHidden(GtkWidget* child) {
  if (!gtk_widget_get_mapped(child)) {
    // GTK hides it until it maps.
    return;
  }
  bool hidden = RNGTK_IS_VIEW(child) && stateOf(child)->isAccessibilityHidden;
  // Only the topmost layer over a surface shows, as in a modal dialog.
  if (GtkWidget* parent = gtk_widget_get_parent(child);
      parent != nullptr && RNGTK_IS_VIEW(parent)) {
    const auto* parentState = stateOf(parent);
    const auto& layers = parentState->layers;
    hidden = hidden || (!layers.empty() && layers.back().widget != child) ||
        (child == parentState->nativeChild &&
         parentState->isNativeChildAccessibilityHidden);
  }
  gtk_accessible_update_state(
      GTK_ACCESSIBLE(child), GTK_ACCESSIBLE_STATE_HIDDEN, hidden, -1);
}

void updateChildrenAccessibilityHidden(GtkWidget* widget) {
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    updateAccessibilityHidden(child);
  }
}

void rngtk_view_dispose(GObject* object) {
  while (GtkWidget* child = gtk_widget_get_first_child(GTK_WIDGET(object))) {
    gtk_widget_unparent(child);
  }
  G_OBJECT_CLASS(rngtk_view_parent_class)->dispose(object);
}

void rngtk_view_finalize(GObject* object) {
  auto* state = stateOf(object);
  for (auto& layer : state->layers) {
    g_clear_object(&layer.previousFocus);
  }
  gsk_transform_unref(state->transform);
  delete state;
  G_OBJECT_CLASS(rngtk_view_parent_class)->finalize(object);
}

// Whether the view measures as its native child, as rngtk_view_measure says.
bool measuresAsNativeChild(GtkWidget* widget) {
  return stateOf(widget)->nativeChild != nullptr && isSizedByGtk(widget);
}

// As its native child trades width for height, while it measures as it.
GtkSizeRequestMode rngtk_view_get_request_mode(GtkWidget* widget) {
  if (measuresAsNativeChild(widget)) {
    return gtk_widget_get_request_mode(stateOf(widget)->nativeChild);
  }
  return GTK_SIZE_REQUEST_CONSTANT_SIZE;
}

// Views have no size of their own: their parent view allocates them the size
// React Native computed. A GTK widget does not know that size, so a view in
// one measures as its frame, unless GTK sizes it: it then measures as its
// native child, which GTK measures where it is, as the widget's own children
// are, or, without one, as nothing along an axis its container fills it on,
// and as its frame along the others, which what it holds gave it.
void rngtk_view_measure(
    GtkWidget* widget,
    GtkOrientation orientation,
    int forSize,
    int* minimum,
    int* natural,
    int* /*minimumBaseline*/,
    int* /*naturalBaseline*/) {
  const auto* state = stateOf(widget);
  const bool horizontal = orientation == GTK_ORIENTATION_HORIZONTAL;
  *minimum = 0;
  *natural = 0;
  if (!isInNativeWidget(widget)) {
    return;
  }
  if (!isSizedByGtk(widget)) {
    const int size = static_cast<int>(std::ceil(
        horizontal ? state->frame.size.width : state->frame.size.height));
    *minimum = state->hasNoMinimumSize ? 0 : size;
    *natural = size;
    return;
  }
  if (state->nativeChild == nullptr) {
    if (!isFilled(widget, orientation)) {
      *minimum = *natural = static_cast<int>(std::ceil(
          horizontal ? state->frame.size.width : state->frame.size.height));
    }
    return;
  }
  // The native child goes inside the insets.
  const auto& insets = state->nativeChildInsets;
  const int along = static_cast<int>(
      horizontal ? insets.left + insets.right : insets.top + insets.bottom);
  const int across = static_cast<int>(
      horizontal ? insets.top + insets.bottom : insets.left + insets.right);
  gtk_widget_measure(
      state->nativeChild,
      orientation,
      forSize < 0 ? -1 : std::max(0, forSize - across),
      minimum,
      natural,
      nullptr,
      nullptr);
  *minimum += along;
  *natural += along;
}

// So the surface already settles when GTK first allocates the view.
void rngtk_view_realize(GtkWidget* widget) {
  GTK_WIDGET_CLASS(rngtk_view_parent_class)->realize(widget);
  settleOnRealize(widget);
}

void rngtk_view_size_allocate(
    GtkWidget* widget,
    int width,
    int height,
    int /*baseline*/) {
  // A new size places the children once the frames it gives them are known, as
  // the surface settles, in the same frame.
  if (!settleOnAllocate(widget, width, height)) {
    placeChildren(widget, width, height);
  }
}

// Whether `transform` turns a view's back to the viewer, as CSS decides it: the
// inverse's third row, third column is negative. Never for one that cannot be
// inverted, which flattens the view to a line.
bool turnsBackToViewer(GskTransform* transform) {
  if (gsk_transform_get_category(transform) >= GSK_TRANSFORM_CATEGORY_2D) {
    return false;
  }
  graphene_matrix_t matrix;
  gsk_transform_to_matrix(transform, &matrix);
  graphene_matrix_t inverse;
  return graphene_matrix_inverse(&matrix, &inverse) &&
      graphene_matrix_get_value(&inverse, 2, 2) < 0;
}

// Whether the view draws `child`. A view whose backface is hidden does not,
// while its transform turns its back to the viewer, as Android hides it then.
// The view decides, not the child, as GTK draws a child whose transform
// changed without asking it to draw again.
bool drawsChild(const ViewState& state, GtkWidget* child) {
  if (child == state.nativeChild) {
    return !state.isNativeChildDrawnByComponent;
  }
  if (!RNGTK_IS_VIEW(child)) {
    return true;
  }
  const auto* childState = stateOf(child);
  return childState->style.backfaceVisible ||
      !turnsBackToViewer(childState->transform);
}

void rngtk_view_snapshot(GtkWidget* widget, GtkSnapshot* snapshot) {
  const auto& state = *stateOf(widget);
  const auto& style = state.style;

  graphene_rect_t bounds;
  graphene_rect_init(
      &bounds,
      0,
      0,
      static_cast<float>(gtk_widget_get_width(widget)),
      static_cast<float>(gtk_widget_get_height(widget)));
  const GskRoundedRect outline = rngtk::viewOutline(style, bounds);

  rngtk::pushFilters(style, snapshot);
  // As CSS draws them: outer shadows below the background, and inset ones
  // above it, below the content.
  rngtk::snapshotBoxShadows(style, outline, /*inset=*/false, snapshot);
  rngtk::snapshotBackground(style, outline, snapshot);
  rngtk::snapshotBoxShadows(style, outline, /*inset=*/true, snapshot);
  if (state.snapshotContent) {
    state.snapshotContent(snapshot, rngtk::viewPaddingBox(style, outline));
  }

  if (style.clipsChildren) {
    gtk_snapshot_push_rounded_clip(snapshot, &outline);
  }
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    if (drawsChild(state, child)) {
      gtk_widget_snapshot_child(widget, child, snapshot);
    }
  }
  if (style.clipsChildren) {
    gtk_snapshot_pop(snapshot);
  }

  // Drawn over the children, as on iOS.
  rngtk::snapshotBorder(style, outline, snapshot);
  rngtk::snapshotOutline(style, outline, snapshot);
  rngtk::popFilters(style, snapshot);
}

// GTK shows a widget to assistive technologies once it has mapped, after its
// own map, in which its children map: they are hidden again here.
void rngtk_view_map(GtkWidget* widget) {
  GTK_WIDGET_CLASS(rngtk_view_parent_class)->map(widget);
  updateChildrenAccessibilityHidden(widget);
  settleOnMap(widget);
}

void rngtk_view_unmap(GtkWidget* widget) {
  settleOnUnmap(widget);
  GTK_WIDGET_CLASS(rngtk_view_parent_class)->unmap(widget);
}

// With pointerEvents box-none, GTK picks what is in the view for the events of
// GTK's own widgets, but not the view itself, so a widget under it gets them.
gboolean rngtk_view_contains(GtkWidget* widget, double x, double y) {
  return stateOf(widget)->pointerEvents !=
      facebook::react::PointerEventsMode::BoxNone &&
      GTK_WIDGET_CLASS(rngtk_view_parent_class)->contains(widget, x, y);
}

// Tab and Shift+Tab move the focus only through a surface's topmost layer,
// while it has one.
gboolean rngtk_view_focus(GtkWidget* widget, GtkDirectionType direction) {
  const auto& layers = stateOf(widget)->layers;
  if (!layers.empty()) {
    return gtk_widget_child_focus(layers.back().widget, direction);
  }
  return GTK_WIDGET_CLASS(rngtk_view_parent_class)->focus(widget, direction);
}

// Sends a key event to the view that has the keyboard focus, or whose
// component's widget has it, as Android sends it to its focused view.
void sendViewKeyEvent(
    GtkWidget* focus,
    bool pressed,
    const rngtk::KeyEvent& event) {
  RngtkView* view = rngtk::viewOfWidget(focus);
  if (view == nullptr) {
    return;
  }
  if (const auto& onKey = stateOf(view)->focusHandlers.onKey) {
    onKey(pressed, event);
  }
}

// The class handler of the view's activate signal, which
// gtk_widget_activate emits.
void rngtk_view_activate(RngtkView* view) {
  if (const auto& onActivate = stateOf(view)->focusHandlers.onActivate) {
    onActivate();
  }
}

// Only while the view itself has the focus: a widget in it, such as a text
// editor, handles its own keys.
gboolean activateFocusedView(
    GtkWidget* widget,
    GVariant* /*arguments*/,
    gpointer /*data*/) {
  return gtk_widget_is_focus(widget) && gtk_widget_activate(widget);
}

} // namespace

static void rngtk_view_class_init(RngtkViewClass* klass) {
  auto* objectClass = G_OBJECT_CLASS(klass);
  objectClass->dispose = rngtk_view_dispose;
  objectClass->finalize = rngtk_view_finalize;

  auto* widgetClass = GTK_WIDGET_CLASS(klass);
  widgetClass->get_request_mode = rngtk_view_get_request_mode;
  widgetClass->measure = rngtk_view_measure;
  widgetClass->realize = rngtk_view_realize;
  widgetClass->size_allocate = rngtk_view_size_allocate;
  widgetClass->snapshot = rngtk_view_snapshot;
  widgetClass->map = rngtk_view_map;
  widgetClass->unmap = rngtk_view_unmap;
  widgetClass->focus = rngtk_view_focus;
  widgetClass->contains = rngtk_view_contains;
  gtk_widget_class_set_activate_signal(
      widgetClass,
      g_signal_new_class_handler(
          "activate",
          G_TYPE_FROM_CLASS(klass),
          static_cast<GSignalFlags>(G_SIGNAL_RUN_FIRST | G_SIGNAL_ACTION),
          G_CALLBACK(rngtk_view_activate),
          nullptr,
          nullptr,
          nullptr,
          G_TYPE_NONE,
          0));
  // The keys that activate GTK's buttons.
  for (const guint key :
       {GDK_KEY_space,
        GDK_KEY_KP_Space,
        GDK_KEY_Return,
        GDK_KEY_ISO_Enter,
        GDK_KEY_KP_Enter}) {
    gtk_widget_class_add_binding(
        widgetClass, key, GdkModifierType{}, activateFocusedView, nullptr);
  }
}

static void rngtk_view_init(RngtkView* view) {
  auto* state = new ViewState();
  static_cast<RngtkViewPrivate*>(rngtk_view_get_instance_private(view))->state =
      state;
  // As the view itself takes and loses the focus: the focus moving into a
  // widget in it, such as a text editor, is none of the view's.
  state->focusWatch = std::make_unique<rngtk::KeyboardFocusWatch>(
      GTK_WIDGET(view), /*withinWidget=*/false, [state](bool focused) {
        const auto& handler = focused ? state->focusHandlers.onFocus
                                      : state->focusHandlers.onBlur;
        if (handler) {
          handler();
        }
      });
  rngtk::followSurfaceKeys(GTK_WIDGET(view), sendViewKeyEvent);
}

namespace rngtk {

GtkWidget* createViewWidget(facebook::react::Tag tag, GType type) {
  auto* view = RNGTK_VIEW(g_object_new(type, nullptr));
  stateOf(view)->tag = tag;
  return GTK_WIDGET(view);
}

void setViewComponentView(RngtkView* view, ComponentView* componentView) {
  stateOf(view)->componentView = componentView;
}

ComponentView* componentViewOf(RngtkView* view) {
  return stateOf(view)->componentView;
}

GtkWidget* containerChildOf(RngtkView* view) {
  return stateOf(view)->containerChild;
}

void resetViewAlignment(RngtkView* view) {
  gtk_widget_set_halign(GTK_WIDGET(view), GTK_ALIGN_FILL);
  gtk_widget_set_valign(GTK_WIDGET(view), GTK_ALIGN_FILL);
}

void insertViewChild(RngtkView* parent, GtkWidget* child, int index) {
  // React children come after the native child, if any.
  GtkWidget* previousSibling = stateOf(parent)->nativeChild;
  for (int i = 0; i < index; ++i) {
    GtkWidget* next = previousSibling != nullptr
        ? gtk_widget_get_next_sibling(previousSibling)
        : gtk_widget_get_first_child(GTK_WIDGET(parent));
    if (next == nullptr) {
      break;
    }
    previousSibling = next;
  }
  gtk_widget_insert_after(child, GTK_WIDGET(parent), previousSibling);
}

void removeViewChild(GtkWidget* child) {
  if (gtk_widget_get_parent(child) != nullptr) {
    gtk_widget_unparent(child);
  }
}

facebook::react::Tag viewTag(RngtkView* view) {
  return stateOf(view)->tag;
}

void setViewHitSlop(
    RngtkView* view,
    const facebook::react::EdgeInsets& hitSlop) {
  stateOf(view)->hitSlop = hitSlop;
}

void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents) {
  using facebook::react::PointerEventsMode;
  auto* state = stateOf(view);
  const bool wasNone = state->pointerEvents == PointerEventsMode::None;
  const bool isNone = pointerEvents == PointerEventsMode::None;
  state->pointerEvents = pointerEvents;
  // GTK doesn't pick the view, or what is in it, for the events of GTK's own
  // widgets, such as a GtkButton's under it. Only as the mode enters or leaves
  // none: a component may make its view untargetable itself.
  if (wasNone != isNone) {
    gtk_widget_set_can_target(GTK_WIDGET(view), !isNone);
  }
}

void setViewHandlesClicks(RngtkView* view, bool handlesClicks) {
  auto* state = stateOf(view);
  if ((state->clickGesture != nullptr) == handlesClicks) {
    return;
  }
  auto* widget = GTK_WIDGET(view);
  if (!handlesClicks) {
    gtk_widget_remove_controller(
        widget, GTK_EVENT_CONTROLLER(state->clickGesture));
    state->clickGesture = nullptr;
    gtk_widget_unset_state_flags(widget, GTK_STATE_FLAG_ACTIVE);
    return;
  }
  // As GtkButton's: in the bubble phase, after the widgets in the view, and
  // claiming on release, so presses that move away stay a scroll's or a
  // drag's. While pressed, the view is :active, as a button is, which a
  // theme's style for the view's CSS classes shows, as a card's.
  auto* gesture = gtk_gesture_click_new();
  gtk_gesture_single_set_button(
      GTK_GESTURE_SINGLE(gesture), GDK_BUTTON_PRIMARY);
  g_signal_connect(
      gesture,
      "pressed",
      G_CALLBACK(+[](GtkGestureClick* gesture,
                     int /*nPress*/,
                     double /*x*/,
                     double /*y*/,
                     gpointer /*data*/) {
        gtk_widget_set_state_flags(
            gtk_event_controller_get_widget(GTK_EVENT_CONTROLLER(gesture)),
            GTK_STATE_FLAG_ACTIVE,
            FALSE);
      }),
      nullptr);
  g_signal_connect(
      gesture,
      "end",
      G_CALLBACK(+[](GtkGesture* gesture,
                     GdkEventSequence* /*sequence*/,
                     gpointer /*data*/) {
        gtk_widget_unset_state_flags(
            gtk_event_controller_get_widget(GTK_EVENT_CONTROLLER(gesture)),
            GTK_STATE_FLAG_ACTIVE);
      }),
      nullptr);
  g_signal_connect(
      gesture,
      "released",
      G_CALLBACK(+[](GtkGestureClick* gesture,
                     int /*nPress*/,
                     double /*x*/,
                     double /*y*/,
                     gpointer /*data*/) {
        gtk_gesture_set_state(GTK_GESTURE(gesture), GTK_EVENT_SEQUENCE_CLAIMED);
      }),
      nullptr);
  // The widget owns it.
  gtk_widget_add_controller(widget, GTK_EVENT_CONTROLLER(gesture));
  state->clickGesture = GTK_GESTURE(gesture);
}

namespace {

// Marks a widget that takes the keyboard focus only until it loses it.
constexpr const char* kFocusableUntilBlurKey = "rngtk-focusable-until-blur";

void onRootFocusChanged(
    GtkRoot* root,
    GParamSpec* /*pspec*/,
    GtkWidget* widget) {
  if (gtk_root_get_focus(root) == widget) {
    return;
  }
  g_signal_handlers_disconnect_by_func(
      root, reinterpret_cast<gpointer>(onRootFocusChanged), widget);
  if (g_object_get_data(G_OBJECT(widget), kFocusableUntilBlurKey) != nullptr) {
    g_object_set_data(G_OBJECT(widget), kFocusableUntilBlurKey, nullptr);
    gtk_widget_set_focusable(widget, FALSE);
  }
}

} // namespace

void setViewFocusable(RngtkView* view, bool focusable) {
  GtkWidget* widget = GTK_WIDGET(view);
  if (focusable) {
    g_object_set_data(G_OBJECT(widget), kFocusableUntilBlurKey, nullptr);
  } else if (
      g_object_get_data(G_OBJECT(widget), kFocusableUntilBlurKey) != nullptr) {
    // Until it loses the focus it was given.
    return;
  }
  gtk_widget_set_focusable(widget, focusable);
}

void blurView(RngtkView* view) {
  GtkRoot* root = gtk_widget_get_root(GTK_WIDGET(view));
  GtkWidget* focus = root != nullptr ? gtk_root_get_focus(root) : nullptr;
  if (focus != nullptr && viewOfWidget(focus) == view) {
    gtk_root_set_focus(root, nullptr);
  }
}

bool focusForAccessibility(GtkWidget* widget) {
  if (gtk_widget_grab_focus(widget)) {
    return true;
  }
  GtkRoot* root = gtk_widget_get_root(widget);
  if (root == nullptr || gtk_widget_get_focusable(widget)) {
    return false;
  }
  gtk_widget_set_focusable(widget, TRUE);
  if (!gtk_widget_grab_focus(widget)) {
    gtk_widget_set_focusable(widget, FALSE);
    return false;
  }
  g_object_set_data(
      G_OBJECT(widget), kFocusableUntilBlurKey, GINT_TO_POINTER(TRUE));
  g_signal_connect_object(
      root,
      "notify::focus-widget",
      G_CALLBACK(onRootFocusChanged),
      widget,
      GConnectFlags{});
  return true;
}

void setViewFocusHandlers(RngtkView* view, ViewFocusHandlers handlers) {
  stateOf(view)->focusHandlers = std::move(handlers);
}

void setViewAccessibleRole(RngtkView* view, GtkAccessibleRole role) {
  GtkWidget* widget = GTK_WIDGET(view);
  if (gtk_accessible_get_accessible_role(GTK_ACCESSIBLE(view)) == role) {
    return;
  }
  GtkWidget* parent = gtk_widget_get_parent(widget);
  if (gtk_widget_get_root(widget) == nullptr || parent == nullptr) {
    g_object_set(view, "accessible-role", role, nullptr);
    return;
  }
  // GTK sets the role of a widget only while it is out of a window.
  if (!RNGTK_IS_VIEW(parent)) {
    LOG(WARNING) << "The role of view " << stateOf(view)->tag
                 << " cannot change while a GTK widget holds it";
    return;
  }
  GtkRoot* root = gtk_widget_get_root(widget);
  GtkWidget* current = gtk_root_get_focus(root);
  // Held while the view is out of its parent.
  g_autoptr(GtkWidget) focus = current != nullptr &&
          (current == widget || gtk_widget_is_ancestor(current, widget))
      ? GTK_WIDGET(g_object_ref(current))
      : nullptr;
  GtkWidget* previousSibling = gtk_widget_get_prev_sibling(widget);
  g_autoptr(GtkWidget) held = GTK_WIDGET(g_object_ref(widget));
  gtk_widget_unparent(widget);
  g_object_set(view, "accessible-role", role, nullptr);
  gtk_widget_insert_after(widget, parent, previousSibling);
  updateAccessibilityHidden(widget);
  if (focus != nullptr) {
    // The window still has it as its focus, which it would move elsewhere
    // once it draws. Setting it again keeps it, and a text's selection,
    // which grabbing the focus would select all of.
    gtk_root_set_focus(root, focus);
  }
}

void setViewAccessibilityHidden(RngtkView* view, bool hidden) {
  stateOf(view)->isAccessibilityHidden = hidden;
  updateAccessibilityHidden(GTK_WIDGET(view));
}

void setViewNativeChildAccessibilityHidden(RngtkView* view, bool hidden) {
  stateOf(view)->isNativeChildAccessibilityHidden = hidden;
  if (stateOf(view)->nativeChild != nullptr) {
    updateAccessibilityHidden(stateOf(view)->nativeChild);
  }
}

namespace {

// Marks a GTK widget that hides the views in it again after it maps.
constexpr const char* kHidesViewsKey = "rngtk-hides-views";

void onNativeParentMapped(GtkWidget* widget, gpointer /*data*/) {
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    if (RNGTK_IS_VIEW(child)) {
      updateAccessibilityHidden(child);
    }
  }
}

} // namespace

void updateViewAccessibilityHidden(RngtkView* view) {
  GtkWidget* widget = GTK_WIDGET(view);
  // A GTK widget maps the views in it as a view does, but does not hide
  // them again, as rngtk_view_map does: after its own map, which maps them.
  if (GtkWidget* parent = gtk_widget_get_parent(widget);
      isInNativeWidget(widget) &&
      g_object_get_data(G_OBJECT(parent), kHidesViewsKey) == nullptr) {
    g_object_set_data(G_OBJECT(parent), kHidesViewsKey, GINT_TO_POINTER(TRUE));
    g_signal_connect_after(
        parent, "map", G_CALLBACK(onNativeParentMapped), nullptr);
  }
  updateAccessibilityHidden(widget);
}

#ifdef RNGTK_DEV
bool isPlacingViews() {
  return allocationDepth > 0;
}
#endif

void setViewFrame(RngtkView* view, const facebook::react::Rect& frame) {
  auto* state = stateOf(view);
  if (state->frame == frame) {
    return;
  }
  const auto previousSize = state->frame.size;
  state->frame = frame;
  GtkWidget* widget = GTK_WIDGET(view);
  if (isInNativeWidget(widget)) {
    // Its size is what it measures as: its frame, unless GTK sizes it, or
    // along the axes GTK leaves to what it holds.
    const bool measuresAsFrame = !isSizedByGtk(widget) ||
        (state->nativeChild == nullptr &&
         ((frame.size.width != previousSize.width &&
           !isFilled(widget, GTK_ORIENTATION_HORIZONTAL)) ||
          (frame.size.height != previousSize.height &&
           !isFilled(widget, GTK_ORIENTATION_VERTICAL))));
    if (measuresAsFrame && frame.size != previousSize) {
      gtk_widget_queue_resize(widget);
    }
  } else if (GtkWidget* parent = gtk_widget_get_parent(widget)) {
    gtk_widget_queue_allocate(parent);
  }
}

facebook::react::Rect viewFrame(RngtkView* view) {
  return stateOf(view)->frame;
}

void setViewHasNoMinimumSize(RngtkView* view, bool hasNoMinimumSize) {
  stateOf(view)->hasNoMinimumSize = hasNoMinimumSize;
  gtk_widget_queue_resize(GTK_WIDGET(view));
}

void setViewTransform(RngtkView* view, GskTransform* transform) {
  auto* state = stateOf(view);
  if (gsk_transform_equal(state->transform, transform)) {
    gsk_transform_unref(transform);
    return;
  }
  gsk_transform_unref(state->transform);
  state->transform = transform;
  if (GtkWidget* parent = gtk_widget_get_parent(GTK_WIDGET(view))) {
    gtk_widget_queue_allocate(parent);
  }
}

void setViewStyle(RngtkView* view, const ViewStyle& style) {
  auto* state = stateOf(view);
  // Native animations update a view's props each frame, often only its
  // transform, which GTK applies without the view drawing again.
  if (state->style == style) {
    return;
  }
  state->style = style;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewContentSnapshot(
    RngtkView* view,
    ViewContentSnapshot snapshotContent) {
  stateOf(view)->snapshotContent = std::move(snapshotContent);
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewNativeChild(RngtkView* view, GtkWidget* child) {
  auto* state = stateOf(view);
  if (state->nativeChild != nullptr) {
    gtk_widget_unparent(state->nativeChild);
  }
  state->nativeChild = child;
  if (child != nullptr) {
    gtk_widget_set_direction(child, state->direction);
    // Below the view's React children.
    gtk_widget_insert_after(child, GTK_WIDGET(view), nullptr);
  }
  settleOnNativeChildChange(GTK_WIDGET(view));
}

void setViewDirection(
    RngtkView* view,
    facebook::react::LayoutDirection layoutDirection) {
  using facebook::react::LayoutDirection;
  auto* state = stateOf(view);
  const auto direction = layoutDirection == LayoutDirection::RightToLeft
      ? GTK_TEXT_DIR_RTL
      : layoutDirection == LayoutDirection::LeftToRight ? GTK_TEXT_DIR_LTR
                                                        : GTK_TEXT_DIR_NONE;
  if (direction == state->direction) {
    return;
  }
  state->direction = direction;
  gtk_widget_set_direction(GTK_WIDGET(view), direction);
  if (state->nativeChild != nullptr) {
    gtk_widget_set_direction(state->nativeChild, direction);
  }
}

void setViewNativeChildDrawnByComponent(
    RngtkView* view,
    bool drawnByComponent) {
  stateOf(view)->isNativeChildDrawnByComponent = drawnByComponent;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewNativeChildLayout(
    RngtkView* view,
    const facebook::react::EdgeInsets& insets,
    int baseline) {
  auto* state = stateOf(view);
  if (state->nativeChildInsets == insets &&
      state->nativeChildBaseline == baseline) {
    return;
  }
  const bool insetsChanged = state->nativeChildInsets != insets;
  state->nativeChildInsets = insets;
  state->nativeChildBaseline = baseline;
  // The insets are part of its size where it measures as its native child.
  if (insetsChanged && measuresAsNativeChild(GTK_WIDGET(view))) {
    gtk_widget_queue_resize(GTK_WIDGET(view));
  } else {
    gtk_widget_queue_allocate(GTK_WIDGET(view));
  }
}

void setSurfaceTouchTargets(
    RngtkView* root,
    FindSurfaceTouchTarget findTouchTarget,
    SurfacePointerHandler::IsViewInside isViewInside) {
  auto* state = stateOf(root);
  state->findTouchTarget = std::move(findTouchTarget);
  state->isViewInside = std::move(isViewInside);
}

void setViewTakesSurfaceInput(RngtkView* view, bool takesInput) {
  auto* state = stateOf(view);
  if (!takesInput) {
    state->pointerHandler.reset();
    state->touchHandler.reset();
    return;
  }
  if (state->touchHandler) {
    return;
  }
  // From the surface the view is in when the input comes, which a view
  // finds through its React parent.
  const auto findTarget =
      [view](facebook::react::Point point) -> std::optional<TouchTarget> {
    RngtkView* root = surfaceRootOf(GTK_WIDGET(view));
    if (root == nullptr || !stateOf(root)->findTouchTarget) {
      return std::nullopt;
    }
    return stateOf(root)->findTouchTarget(view, point);
  };
  const auto isViewInside =
      [view](facebook::react::Tag tag, facebook::react::Tag ancestor) {
        RngtkView* root = surfaceRootOf(GTK_WIDGET(view));
        return root != nullptr && stateOf(root)->isViewInside &&
            stateOf(root)->isViewInside(tag, ancestor);
      };
  state->touchHandler =
      std::make_unique<SurfaceTouchHandler>(GTK_WIDGET(view), findTarget);
  state->pointerHandler = std::make_unique<SurfacePointerHandler>(
      GTK_WIDGET(view), *state->touchHandler, findTarget, isViewInside);
}

bool isUnderSurfaceLayer(GtkWidget* widget) {
  RngtkView* root = surfaceRootOf(widget);
  if (root == nullptr) {
    return false;
  }
  const auto& layers = stateOf(root)->layers;
  if (layers.empty()) {
    return false;
  }
  GtkWidget* topmost = layers.back().widget;
  return widget != topmost && !gtk_widget_is_ancestor(widget, topmost);
}

bool showSurfaceLayer(RngtkView* view, GtkWidget* layer) {
  RngtkView* root = surfaceRootOf(GTK_WIDGET(view));
  if (root == nullptr) {
    return false;
  }
  GtkRoot* window = gtk_widget_get_root(GTK_WIDGET(root));
  GtkWidget* focus = window != nullptr ? gtk_root_get_focus(window) : nullptr;
  stateOf(root)->layers.push_back(
      SurfaceLayer{
          .widget = layer,
          .previousFocus =
              focus != nullptr ? GTK_WIDGET(g_object_ref(focus)) : nullptr});
  // Last, so it is drawn over the surface's views and the earlier layers.
  gtk_widget_insert_before(layer, GTK_WIDGET(root), nullptr);
  // It covers them from assistive technologies too. The views in it mapped
  // with it.
  updateChildrenAccessibilityHidden(GTK_WIDGET(root));
  updateChildrenAccessibilityHidden(layer);
  gtk_widget_set_focusable(layer, FALSE);
  if (!gtk_widget_child_focus(layer, GTK_DIR_TAB_FORWARD)) {
    gtk_widget_set_focusable(layer, TRUE);
    gtk_widget_grab_focus(layer);
  }
  return true;
}

void hideSurfaceLayer(GtkWidget* layer) {
  GtkWidget* root = gtk_widget_get_parent(layer);
  if (root == nullptr || !RNGTK_IS_VIEW(root)) {
    return;
  }
  auto& layers = stateOf(root)->layers;
  auto shown = std::ranges::find(layers, layer, &SurfaceLayer::widget);
  if (shown == layers.end()) {
    return;
  }
  const bool wasTopmost = std::next(shown) == layers.end();
  GtkWidget* previousFocus = shown->previousFocus;
  layers.erase(shown);
  gtk_widget_unparent(layer);
  updateChildrenAccessibilityHidden(root);
  // Unless what had it has left the window since.
  if (wasTopmost && previousFocus != nullptr &&
      gtk_widget_get_root(previousFocus) == gtk_widget_get_root(root)) {
    gtk_widget_grab_focus(previousFocus);
  }
  g_clear_object(&previousFocus);
}

} // namespace rngtk
