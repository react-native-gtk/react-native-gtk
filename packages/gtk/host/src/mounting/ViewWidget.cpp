#include "mounting/ViewWidget.h"

#include "input/KeyboardFocus.h"

#include <glog/logging.h>
#include <rngtk/ComponentView.h>

#include <algorithm>
#include <cmath>
#include <iterator>
#include <memory>
#include <utility>
#include <vector>

namespace {

// A layer over a surface, as showSurfaceLayer shows it.
struct SurfaceLayer {
  GtkWidget* widget;
  // A reference to what had the keyboard focus when the layer showed, or
  // null.
  GtkWidget* previousFocus;
};

struct ViewState {
  facebook::react::Tag tag{};
  facebook::react::PointerEventsMode pointerEvents{};
  facebook::react::EdgeInsets hitSlop{};
  rngtk::ViewFocusHandlers focusHandlers;
  // Sends focusHandlers' onFocus and onBlur.
  std::unique_ptr<rngtk::KeyboardFocusWatch> focusWatch;
  facebook::react::Rect frame;
  GskTransform* transform{nullptr};
  rngtk::ViewStyle style;
  rngtk::ViewContentSnapshot snapshotContent;
  // A GTK widget showing the view's content, such as a text editor.
  GtkWidget* nativeChild{nullptr};
  facebook::react::EdgeInsets nativeChildInsets{};
  int nativeChildBaseline{-1};
  // The component view that shows the view, if any.
  rngtk::ComponentView* componentView{nullptr};
  // Whether the component draws the native child, rather than the view.
  bool isNativeChildDrawnByComponent{false};
  // Whether assistive technologies skip the view and its descendants.
  bool isAccessibilityHidden{false};
  // Whether assistive technologies skip its native child.
  bool isNativeChildAccessibilityHidden{false};
  bool isSurfaceRoot{false};
  // For a surface's root: what runs with each new size, and its last.
  std::function<void(int, int)> onResize;
  int width{-1};
  int height{-1};
  // For a view GTK sizes: what runs with what GTK says of its size, and what
  // it said last.
  std::function<void(const rngtk::SizedByGtkState&)> onSizedByGtk;
  rngtk::SizedByGtkState sizedByGtk;
  // The view whose child it is in React Native's tree, while it is mounted,
  // which a GTK widget it holds may stand between.
  RngtkView* reactParent{nullptr};
  // For a surface's root: what commits what GTK says of its views' sizes.
  rngtk::SizedByGtkCommit commitSizedByGtk;
  // Whether its surface's settling reads where GTK placed it.
  bool isPlacedByGtk{false};
  // While the surface's settling measures its native child
  // (startMeasuring).
  bool isMeasuredByGtk{false};
  // For a view GTK sizes: the widget a container holds in its place, if any,
  // which GTK places for it.
  GtkWidget* containerChild{nullptr};
  // Whether, in a GTK widget, it asks for no minimum size.
  bool hasNoMinimumSize{false};
  // Whether it waits for the surface to settle, with its children unplaced.
  bool isSettling{false};
  // The layers shown over the surface, the topmost last.
  std::vector<SurfaceLayer> layers;
};

} // namespace

struct RngtkViewPrivate {
  // GObject does not run C++ constructors, so the C++ state is allocated in
  // init and freed in finalize.
  ViewState* state;
};

G_DEFINE_TYPE_WITH_PRIVATE(RngtkView, rngtk_view, GTK_TYPE_WIDGET)

namespace {

ViewState* stateOf(gpointer view) {
  return static_cast<RngtkViewPrivate*>(
             rngtk_view_get_instance_private(RNGTK_VIEW(view)))
      ->state;
}

// Whether a component put the view in a GTK widget, rather than in its
// parent view.
bool isInNativeWidget(GtkWidget* widget) {
  GtkWidget* parent = gtk_widget_get_parent(widget);
  return parent != nullptr && !RNGTK_IS_VIEW(parent) &&
      !stateOf(widget)->isSurfaceRoot;
}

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

#ifdef RNGTK_DEV
// How many views are placing their children, one inside another. Main thread
// only.
int allocationDepth = 0;
#endif

// Whether GTK sizes the view, as its component asks, where a GTK widget holds
// it. React Native's layout sizes every other view.
bool isSizedByGtk(GtkWidget* widget) {
  return stateOf(widget)->onSizedByGtk && isInNativeWidget(widget);
}

// Whether the view measures as its native child, as rngtk_view_measure says.
bool measuresAsNativeChild(GtkWidget* widget) {
  return stateOf(widget)->nativeChild != nullptr && isSizedByGtk(widget);
}

// Whether the container of a view GTK sizes fills it along `orientation`, as
// GTK fills a widget aligned GTK_ALIGN_FILL or GTK_ALIGN_BASELINE_FILL, so it
// takes what GTK allocates it there, rather than asking for what it holds.
bool isFilled(GtkWidget* widget, GtkOrientation orientation) {
  if (orientation == GTK_ORIENTATION_HORIZONTAL) {
    // Which GTK gives as GTK_ALIGN_FILL for either.
    return gtk_widget_get_halign(widget) == GTK_ALIGN_FILL;
  }
  const GtkAlign valign = gtk_widget_get_valign(widget);
  return valign == GTK_ALIGN_FILL || valign == GTK_ALIGN_BASELINE_FILL;
}

// The native child's natural size: its natural width, and its height for
// `width`, the width it has in the view, which it may trade height for, as a
// label that wraps does. Its minimum width at least, as GTK allows no less.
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

// Places the view's children at their frames: as GTK allocates the view, or,
// for a new size, once the surface has settled it.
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
#ifdef RNGTK_DEV
  --allocationDepth;
#endif
}

// The views of a surface GTK gave a size React Native has not heard of, which
// wait for GTK to finish allocating the surface, the views GTK places, whose
// positions it reads then, as GTK moves a widget without allocating it again,
// and the views that hold a native child, whose natural size it measures
// then, as what the child holds changes it without allocating the view.
struct SurfaceSettling {
  // Each holds a reference.
  std::vector<GtkWidget*> views;
  // The mapped views GTK places. Each holds a reference.
  std::vector<GtkWidget*> placedViews;
  // The mapped views React Native lays out that hold a native child, which
  // GTK measures. Each holds a reference.
  std::vector<GtkWidget*> measuredViews;
  // What views reported, by the root of their React Native surface, which
  // each holds a reference to, to commit together.
  std::vector<std::pair<GtkWidget*, std::vector<rngtk::SizedByGtkUpdate>>>
      reports;
  // While settleViews runs.
  bool isSettling{false};

  ~SurfaceSettling() {
    for (GtkWidget* view : views) {
      g_object_unref(view);
    }
    for (GtkWidget* view : placedViews) {
      g_object_unref(view);
    }
    for (GtkWidget* view : measuredViews) {
      g_object_unref(view);
    }
    for (auto& [root, updates] : reports) {
      g_object_unref(root);
    }
  }
};

constexpr const char* kSurfaceSettlingKey = "rngtk-surface-settling";

// Far more than views nest: sizes that have not settled by then never will.
constexpr int kMaxSettlingPasses = 64;

// Whether GTK's size for the view reaches React Native.
bool reportsItsSize(GtkWidget* widget) {
  const auto* state = stateOf(widget);
  return static_cast<bool>(state->onResize) ||
      static_cast<bool>(state->onSizedByGtk);
}

// Reports the size of a view GTK gave one, which may commit and mount.
void reportSize(GtkWidget* widget) {
  auto* state = stateOf(widget);
  state->isSettling = false;
  if (state->onResize) {
    state->onResize(state->width, state->height);
  } else if (state->onSizedByGtk) {
    state->onSizedByGtk(state->sizedByGtk);
  }
}

// The root view of the surface `widget` is in, or null.
RngtkView* surfaceRootOf(GtkWidget* widget) {
  for (; widget != nullptr; widget = gtk_widget_get_parent(widget)) {
    if (RNGTK_IS_VIEW(widget) && stateOf(widget)->isSurfaceRoot) {
      return RNGTK_VIEW(widget);
    }
  }
  return nullptr;
}

// What GTK places for the view: the widget a container holds in its place,
// if it has one, or the view.
GtkWidget* placedWidgetOf(GtkWidget* view) {
  GtkWidget* containerChild = stateOf(view)->containerChild;
  return containerChild != nullptr ? containerChild : view;
}

// Commits what views reported, each surface's in one commit.
void commitReports(SurfaceSettling& settling) {
  auto reports = std::exchange(settling.reports, {});
  for (auto& [root, updates] : reports) {
    if (const auto& commit = stateOf(root)->commitSizedByGtk) {
      commit(std::move(updates));
    }
    g_object_unref(root);
  }
}

// Where GTK placed what it places for a view (placedWidgetOf), from its
// border box: its top left corner, from its React parent's top left corner
// inside its border, as an absolutely positioned view's left and top are,
// and its size. The parent is where its component shows it: its view, or the
// widget a container holds in the view's place (containerChildOf). None while
// it has no parent, or no common ancestor with it.
std::optional<facebook::react::Rect> placedFrame(GtkWidget* view) {
  RngtkView* parent = stateOf(view)->reactParent;
  if (parent == nullptr) {
    return std::nullopt;
  }
  GtkWidget* shown = placedWidgetOf(GTK_WIDGET(parent));
  // Each from its border box: GTK's coordinates start inside a widget's
  // border and padding.
  graphene_rect_t bounds;
  graphene_rect_t shownBounds;
  if (!gtk_widget_compute_bounds(placedWidgetOf(view), shown, &bounds) ||
      !gtk_widget_compute_bounds(shown, shown, &shownBounds)) {
    return std::nullopt;
  }
  const auto& borderWidths = stateOf(parent)->style.borderWidths;
  return facebook::react::Rect{
      .origin =
          {.x = bounds.origin.x - shownBounds.origin.x - borderWidths[3],
           .y = bounds.origin.y - shownBounds.origin.y - borderWidths[0]},
      .size = {.width = bounds.size.width, .height = bounds.size.height}};
}

// The natural size of the native child of a view React Native lays out, for
// the view's width, inside the insets around the child.
facebook::react::Size nativeChildNaturalSize(GtkWidget* view, int width) {
  const auto* state = stateOf(view);
  const auto& insets = state->nativeChildInsets;
  return naturalSize(
      state->nativeChild,
      std::max(0, width - static_cast<int>(insets.left + insets.right)));
}

// Measures again the native child of a view React Native lays out, at the
// width GTK allocated the view, as what the child holds may have changed
// since without GTK allocating the view again. Returns whether that is new.
bool updateNaturalSize(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->sizedByGtk.natural || state->nativeChild == nullptr) {
    return false;
  }
  const auto natural = nativeChildNaturalSize(view, gtk_widget_get_width(view));
  if (natural == *state->sizedByGtk.natural) {
    return false;
  }
  state->sizedByGtk.natural = natural;
  return true;
}

// Reads where GTK placed a view it holds, which GTK may have moved without
// allocating it again, and, for the widget a container holds in a view's
// place, also its size, which no allocation of the view reports. Returns
// whether that is new.
bool updatePlacement(GtkWidget* view) {
  auto* state = stateOf(view);
  const auto frame = placedFrame(view);
  if (!frame) {
    return false;
  }
  auto allocation = state->sizedByGtk.allocated;
  if (state->containerChild != nullptr) {
    // GTK sizes the widget, as a native child.
    allocation = rngtk::SizedByGtkState::Allocation{
        .position = frame->origin,
        .width = frame->size.width,
        .height = frame->size.height};
  } else if (allocation) {
    allocation->position = frame->origin;
  }
  if (allocation == state->sizedByGtk.allocated) {
    return false;
  }
  state->sizedByGtk.allocated = allocation;
  return true;
}

SurfaceSettling& settlingOf(GtkWidget* widget);

// Has the surface's settling read where GTK places what it places for the
// view, while that is mapped.
void startPlacing(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isPlacedByGtk) {
    state->isPlacedByGtk = true;
    settlingOf(placedWidgetOf(view))
        .placedViews.push_back(GTK_WIDGET(g_object_ref(view)));
  }
}

// Whether the view holds a native child GTK measures for React Native, which
// lays the view out.
bool isMeasuredByGtk(GtkWidget* view) {
  const auto* state = stateOf(view);
  return state->onSizedByGtk && state->nativeChild != nullptr &&
      !isInNativeWidget(view);
}

// Has the surface's settling measure the view's native child, while the view
// is mapped.
void startMeasuring(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isMeasuredByGtk) {
    state->isMeasuredByGtk = true;
    settlingOf(view).measuredViews.push_back(GTK_WIDGET(g_object_ref(view)));
  }
}

void stopMeasuring(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isMeasuredByGtk) {
    return;
  }
  state->isMeasuredByGtk = false;
  auto& measuredViews = settlingOf(view).measuredViews;
  const auto measured = std::ranges::find(measuredViews, view);
  if (measured != measuredViews.end()) {
    measuredViews.erase(measured);
    g_object_unref(view);
  }
}

void stopPlacing(GtkWidget* view) {
  auto* state = stateOf(view);
  if (!state->isPlacedByGtk) {
    return;
  }
  state->isPlacedByGtk = false;
  auto& placedViews = settlingOf(placedWidgetOf(view)).placedViews;
  const auto placed = std::ranges::find(placedViews, view);
  if (placed != placedViews.end()) {
    placedViews.erase(placed);
    g_object_unref(view);
  }
}

// Runs after GTK has allocated the surface, with no widget being allocated, so
// React Native can commit and mount, which adds, removes and queues widgets as
// any change does: GTK's allocation clears what is queued while it runs.
// Reports the new sizes and positions, in one commit for each React Native
// surface, then has their views place their children at the frames those
// sizes gave them, which gives views inside those their sizes, until none is
// new: however many views nest, GTK's layout phase, which runs only so many
// times a frame, has to run again once, and the frame paints only what
// settled.
void settleViews(
    GdkSurface* surface,
    int /*width*/,
    int /*height*/,
    gpointer data) {
  auto& settling = *static_cast<SurfaceSettling*>(data);
  settling.isSettling = true;
  auto& views = settling.views;
  for (int pass = 0;; ++pass) {
    for (GtkWidget* view : settling.placedViews) {
      auto* state = stateOf(view);
      if (!state->isSettling && updatePlacement(view)) {
        state->isSettling = true;
        views.push_back(GTK_WIDGET(g_object_ref(view)));
      }
    }
    // What the last pass committed may have changed what a native child
    // holds, as the rows of a list: React Native hears of the child's new
    // size in this layout, rather than once GTK allocates the view again.
    for (GtkWidget* view : settling.measuredViews) {
      auto* state = stateOf(view);
      if (!state->isSettling && updateNaturalSize(view)) {
        state->isSettling = true;
        views.push_back(GTK_WIDGET(g_object_ref(view)));
      }
    }
    if (views.empty()) {
      break;
    }
    if (pass == kMaxSettlingPasses) {
      LOG(ERROR)
          << "The sizes of GTK's widgets and React Native's views do not "
             "settle";
      gdk_surface_request_layout(surface);
      break;
    }
    const auto settled = std::exchange(views, {});
    for (GtkWidget* view : settled) {
      reportSize(view);
    }
    commitReports(settling);
    for (GtkWidget* view : settled) {
      // A commit may have removed it from the window.
      if (gtk_widget_get_root(view) != nullptr) {
        placeChildren(
            view, gtk_widget_get_width(view), gtk_widget_get_height(view));
      }
      g_object_unref(view);
    }
  }
  // What views reported without a new size, as when React Native replaced
  // their state.
  commitReports(settling);
  settling.isSettling = false;
}

// What holds the views of the surface `widget` is in, which runs settleViews
// from now on: the next layout, as what connects during a layout does not run
// in it.
SurfaceSettling& settlingOf(GtkWidget* widget) {
  GdkSurface* surface = gtk_native_get_surface(gtk_widget_get_native(widget));
  auto* settling = static_cast<SurfaceSettling*>(
      g_object_get_data(G_OBJECT(surface), kSurfaceSettlingKey));
  if (settling == nullptr) {
    settling = new SurfaceSettling();
    g_object_set_data_full(
        G_OBJECT(surface), kSurfaceSettlingKey, settling, [](gpointer data) {
          delete static_cast<SurfaceSettling*>(data);
        });
    // After GTK's own handler, which allocates the surface.
    g_signal_connect_after(
        surface, "layout", G_CALLBACK(settleViews), settling);
    gdk_surface_request_layout(surface);
  }
  return *settling;
}

// So the surface already settles when GTK first allocates the view.
void rngtk_view_realize(GtkWidget* widget) {
  GTK_WIDGET_CLASS(rngtk_view_parent_class)->realize(widget);
  if (reportsItsSize(widget)) {
    settlingOf(widget);
  }
}

// Keeps what GTK says of the view's size, and returns whether it is new.
bool updateSize(GtkWidget* widget, int width, int height) {
  auto* state = stateOf(widget);
  if (state->onResize) {
    const bool changed = width != state->width || height != state->height;
    state->width = width;
    state->height = height;
    return changed;
  }
  if (!state->onSizedByGtk) {
    return false;
  }
  rngtk::SizedByGtkState size;
  if (isInNativeWidget(widget)) {
    // A native child is GTK's to size; what React Native lays out sizes the
    // view along the axes it is not filled on.
    const bool withNativeChild = state->nativeChild != nullptr;
    size.allocated = rngtk::SizedByGtkState::Allocation{};
    // GTK has placed it, and its ancestors, before it allocates it.
    if (const auto frame = placedFrame(widget)) {
      size.allocated->position = frame->origin;
    }
    if (withNativeChild || isFilled(widget, GTK_ORIENTATION_HORIZONTAL)) {
      size.allocated->width = static_cast<facebook::react::Float>(width);
    }
    if (withNativeChild || isFilled(widget, GTK_ORIENTATION_VERTICAL)) {
      size.allocated->height = static_cast<facebook::react::Float>(height);
    }
  } else if (state->nativeChild != nullptr) {
    size.natural = nativeChildNaturalSize(widget, width);
  }
  const bool changed = size != state->sizedByGtk;
  state->sizedByGtk = size;
  return changed;
}

void rngtk_view_size_allocate(
    GtkWidget* widget,
    int width,
    int height,
    int /*baseline*/) {
  auto* state = stateOf(widget);
  // A new size places the children once the frames it gives them are known, as
  // the surface settles, in the same frame.
  if (updateSize(widget, width, height) && !state->isSettling) {
    state->isSettling = true;
    settlingOf(widget).views.push_back(GTK_WIDGET(g_object_ref(widget)));
  }
  if (!state->isSettling) {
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
  // GTK places it while it is mapped, or measures its native child.
  if (isSizedByGtk(widget)) {
    startPlacing(widget);
  } else if (isMeasuredByGtk(widget)) {
    startMeasuring(widget);
  }
}

void rngtk_view_unmap(GtkWidget* widget) {
  stopPlacing(widget);
  stopMeasuring(widget);
  GTK_WIDGET_CLASS(rngtk_view_parent_class)->unmap(widget);
}

// The widget a container holds in a view's place, as GTK maps and unmaps it.
void onContainerChildMapped(GtkWidget* /*containerChild*/, gpointer view) {
  startPlacing(GTK_WIDGET(view));
}

void onContainerChildUnmapped(GtkWidget* /*containerChild*/, gpointer view) {
  stopPlacing(GTK_WIDGET(view));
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
}

namespace rngtk {

GtkWidget* createViewWidget(facebook::react::Tag tag, GType type) {
  auto* view = RNGTK_VIEW(g_object_new(type, nullptr));
  stateOf(view)->tag = tag;
  return GTK_WIDGET(view);
}

void makeViewSurfaceRoot(
    RngtkView* view,
    std::function<void(int width, int height)> onResize) {
  stateOf(view)->isSurfaceRoot = true;
  stateOf(view)->onResize = std::move(onResize);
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

void setViewSizedByGtk(
    RngtkView* view,
    std::function<void(const SizedByGtkState& size)> onSize) {
  auto* state = stateOf(view);
  if (!onSize) {
    setViewSizedByGtkContainerChild(view, nullptr);
    stopMeasuring(GTK_WIDGET(view));
  }
  state->onSizedByGtk = std::move(onSize);
  // So the next allocation reports what GTK says.
  state->sizedByGtk = {};
  if (gtk_widget_get_mapped(GTK_WIDGET(view))) {
    if (isSizedByGtk(GTK_WIDGET(view))) {
      startPlacing(GTK_WIDGET(view));
    } else if (isMeasuredByGtk(GTK_WIDGET(view))) {
      startMeasuring(GTK_WIDGET(view));
    }
  }
  gtk_widget_queue_resize(GTK_WIDGET(view));
}

void setViewSizedByGtkContainerChild(RngtkView* view, GtkWidget* widget) {
  auto* state = stateOf(view);
  if (state->containerChild == widget) {
    return;
  }
  if (state->containerChild != nullptr) {
    stopPlacing(GTK_WIDGET(view));
    g_signal_handlers_disconnect_by_data(state->containerChild, view);
  }
  state->containerChild = widget;
  state->sizedByGtk = {};
  if (widget == nullptr) {
    return;
  }
  g_signal_connect(widget, "map", G_CALLBACK(onContainerChildMapped), view);
  g_signal_connect(widget, "unmap", G_CALLBACK(onContainerChildUnmapped), view);
  if (gtk_widget_get_mapped(widget)) {
    startPlacing(GTK_WIDGET(view));
  }
}

void setViewReactParent(RngtkView* view, RngtkView* parent) {
  stateOf(view)->reactParent = parent;
}

void resetViewAlignment(RngtkView* view) {
  gtk_widget_set_halign(GTK_WIDGET(view), GTK_ALIGN_FILL);
  gtk_widget_set_valign(GTK_WIDGET(view), GTK_ALIGN_FILL);
}

void setViewSizedByGtkCommit(RngtkView* root, SizedByGtkCommit commit) {
  stateOf(root)->commitSizedByGtk = std::move(commit);
}

void reportSizedByGtk(RngtkView* view, SizedByGtkUpdate update) {
  GtkWidget* placed = placedWidgetOf(GTK_WIDGET(view));
  GtkWidget* root = GTK_WIDGET(surfaceRootOf(placed));
  if (root == nullptr || gtk_widget_get_native(placed) == nullptr) {
    // Out of any window, GTK says nothing of it.
    return;
  }
  auto& settling = settlingOf(placed);
  auto reports = std::ranges::find(
      settling.reports, root, [](const auto& entry) { return entry.first; });
  if (reports == settling.reports.end()) {
    settling.reports.emplace_back(
        GTK_WIDGET(g_object_ref(root)), std::vector<SizedByGtkUpdate>{});
    reports = std::prev(settling.reports.end());
  }
  // Its latest only.
  auto& updates = reports->second;
  const auto previous =
      std::ranges::find(updates, update.family, &SizedByGtkUpdate::family);
  if (previous != updates.end()) {
    *previous = std::move(update);
  } else {
    updates.push_back(std::move(update));
  }
  // Committed as the surface settles: in this layout, if it is settling, or
  // in the next.
  if (!settling.isSettling) {
    gdk_surface_request_layout(
        gtk_native_get_surface(gtk_widget_get_native(placed)));
  }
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
  stateOf(view)->pointerEvents = pointerEvents;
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
  GtkWidget* focus = gtk_root_get_focus(root);
  const bool hadFocus = focus != nullptr &&
      (focus == widget || gtk_widget_is_ancestor(focus, widget));
  if (hadFocus) {
    g_object_ref(focus);
  }
  GtkWidget* previousSibling = gtk_widget_get_prev_sibling(widget);
  g_object_ref(widget);
  gtk_widget_unparent(widget);
  g_object_set(view, "accessible-role", role, nullptr);
  gtk_widget_insert_after(widget, parent, previousSibling);
  updateAccessibilityHidden(widget);
  g_object_unref(widget);
  if (hadFocus) {
    // The window still has it as its focus, which it would move elsewhere
    // once it draws. Setting it again keeps it, and a text's selection,
    // which grabbing the focus would select all of.
    gtk_root_set_focus(root, focus);
    g_object_unref(focus);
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

namespace {

// Hit tests the children of `widget`, a view or a GTK widget a component
// added, at `point` in its coordinates. The last child is drawn on top. GTK
// knows where each child is, with its transform and any scrolling; a child
// that cannot be located, such as one scaled to nothing, is not hit, nor is
// one that GTK does not target either. A scrollbar GTK shows there takes the
// press, for `view`, the view around it: what is below it is not pressed.
std::optional<HitTestResult>
hitTestChildren(RngtkView* view, GtkWidget* widget, graphene_point_t point) {
  for (GtkWidget* child = gtk_widget_get_last_child(widget); child != nullptr;
       child = gtk_widget_get_prev_sibling(child)) {
    graphene_point_t childPoint;
    if (!gtk_widget_get_mapped(child) || !gtk_widget_get_can_target(child) ||
        !gtk_widget_compute_point(widget, child, &point, &childPoint)) {
      continue;
    }
    if (RNGTK_IS_VIEW(child)) {
      if (auto hit = hitTestView(
              RNGTK_VIEW(child), {.x = childPoint.x, .y = childPoint.y})) {
        return hit;
      }
      continue;
    }
    if (GTK_IS_SCROLLBAR(child) &&
        gtk_widget_contains(child, childPoint.x, childPoint.y) &&
        gtk_widget_pick(child, childPoint.x, childPoint.y, GTK_PICK_DEFAULT) !=
            nullptr) {
      graphene_point_t viewPoint;
      if (gtk_widget_compute_point(
              child, GTK_WIDGET(view), &childPoint, &viewPoint)) {
        return HitTestResult{
            .tag = stateOf(view)->tag,
            .point = {.x = viewPoint.x, .y = viewPoint.y}};
      }
    }
    // A GTK widget that clips its children, such as a viewport, hides the
    // views in it outside its bounds.
    const bool inside = childPoint.x >= 0 && childPoint.y >= 0 &&
        childPoint.x < gtk_widget_get_width(child) &&
        childPoint.y < gtk_widget_get_height(child);
    if (!inside && gtk_widget_get_overflow(child) == GTK_OVERFLOW_HIDDEN) {
      continue;
    }
    if (auto hit = hitTestChildren(view, child, childPoint)) {
      return hit;
    }
  }
  return std::nullopt;
}

} // namespace

std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point) {
  using facebook::react::PointerEventsMode;

  const auto* state = stateOf(view);
  if (state->pointerEvents == PointerEventsMode::None) {
    return std::nullopt;
  }
  GtkWidget* widget = GTK_WIDGET(view);
  // Only a surface's topmost layer takes touches while it has one.
  if (!state->layers.empty()) {
    GtkWidget* layer = state->layers.back().widget;
    const graphene_point_t surfacePoint{point.x, point.y};
    graphene_point_t layerPoint;
    if (!gtk_widget_compute_point(widget, layer, &surfacePoint, &layerPoint)) {
      return std::nullopt;
    }
    return hitTestChildren(view, layer, layerPoint);
  }
  const bool inside = point.x >= 0 && point.y >= 0 &&
      point.x < gtk_widget_get_width(widget) &&
      point.y < gtk_widget_get_height(widget);
  if (!inside && state->style.clipsChildren) {
    return std::nullopt;
  }

  if (state->pointerEvents != PointerEventsMode::BoxOnly) {
    if (auto hit = hitTestChildren(view, widget, {point.x, point.y})) {
      return hit;
    }
  }

  const auto& slop = state->hitSlop;
  const bool insideSlop = point.x >= -slop.left && point.y >= -slop.top &&
      point.x < gtk_widget_get_width(widget) + slop.right &&
      point.y < gtk_widget_get_height(widget) + slop.bottom;
  if (insideSlop && state->pointerEvents != PointerEventsMode::BoxNone) {
    return HitTestResult{.tag = state->tag, .point = point};
  }
  return std::nullopt;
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
    // Below the view's React children.
    gtk_widget_insert_after(child, GTK_WIDGET(view), nullptr);
  }
  if (gtk_widget_get_mapped(GTK_WIDGET(view))) {
    if (isMeasuredByGtk(GTK_WIDGET(view))) {
      startMeasuring(GTK_WIDGET(view));
    } else {
      stopMeasuring(GTK_WIDGET(view));
    }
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
