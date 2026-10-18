#include "ViewWidget.h"

#include <algorithm>
#include <cmath>
#include <memory>

namespace {

// What a view that scrolls its content (a ScrollView) adds.
struct ScrollState {
  // The view's child; its viewport holds the view's one React child, the
  // content container.
  GtkScrolledWindow* scrolledWindow;
  GtkViewport* viewport;
  bool horizontal{false};
  std::function<void(const rngtk::ScrollMetrics&)> onScroll;

  // An animated scroll in progress.
  guint animationTickId{0};
  gint64 animationStartTime{0};
  graphene_point_t animationFrom{};
  graphene_point_t animationTo{};
};

struct ViewState {
  facebook::react::Tag tag{};
  facebook::react::PointerEventsMode pointerEvents{};
  facebook::react::Rect frame;
  GskTransform* transform{nullptr};
  rngtk::ViewStyle style;
  PangoLayout* textLayout{nullptr};
  graphene_point_t textOrigin{};
  std::optional<graphene_rect_t> textClip;
  rngtk::ViewImage image;
  std::unique_ptr<ScrollState> scroll;
  // A GTK widget showing the view's content, such as a text editor.
  GtkWidget* nativeChild{nullptr};
  facebook::react::EdgeInsets nativeChildInsets{};
  int nativeChildBaseline{-1};
  std::function<void(int, int)> onResize;
  int width{-1};
  int height{-1};
};

constexpr gint64 kScrollAnimationDurationUs = 250'000;

} // namespace

struct _RngtkView {
  GtkWidget parent_instance;
  // GObject does not run C++ constructors, so the C++ state is allocated in
  // init and freed in finalize.
  ViewState* state;
};

G_DEFINE_FINAL_TYPE(RngtkView, rngtk_view, GTK_TYPE_WIDGET)

namespace {

GtkAdjustment* horizontalAdjustment(const ScrollState& scroll) {
  return gtk_scrolled_window_get_hadjustment(scroll.scrolledWindow);
}

GtkAdjustment* verticalAdjustment(const ScrollState& scroll) {
  return gtk_scrolled_window_get_vadjustment(scroll.scrolledWindow);
}

facebook::react::Point scrollOffset(const ScrollState& scroll) {
  return facebook::react::Point{
      .x = static_cast<facebook::react::Float>(
          gtk_adjustment_get_value(horizontalAdjustment(scroll))),
      .y = static_cast<facebook::react::Float>(
          gtk_adjustment_get_value(verticalAdjustment(scroll)))};
}

rngtk::ScrollMetrics scrollMetrics(const ScrollState& scroll) {
  using facebook::react::Float;
  GtkAdjustment* horizontal = horizontalAdjustment(scroll);
  GtkAdjustment* vertical = verticalAdjustment(scroll);
  return rngtk::ScrollMetrics{
      .contentOffset = scrollOffset(scroll),
      .contentSize =
          {.width = static_cast<Float>(gtk_adjustment_get_upper(horizontal)),
           .height = static_cast<Float>(gtk_adjustment_get_upper(vertical))},
      .containerSize = {
          .width = static_cast<Float>(gtk_adjustment_get_page_size(horizontal)),
          .height =
              static_cast<Float>(gtk_adjustment_get_page_size(vertical))}};
}

void onScrollValueChanged(GtkAdjustment* /*adjustment*/, gpointer view) {
  const auto& scroll = *RNGTK_VIEW(view)->state->scroll;
  if (scroll.onScroll) {
    scroll.onScroll(scrollMetrics(scroll));
  }
}

void stopScrollAnimation(ScrollState& scroll) {
  if (scroll.animationTickId != 0) {
    gtk_widget_remove_tick_callback(
        GTK_WIDGET(scroll.scrolledWindow), scroll.animationTickId);
    scroll.animationTickId = 0;
  }
}

gboolean onScrollAnimationTick(
    GtkWidget* /*widget*/,
    GdkFrameClock* frameClock,
    gpointer view) {
  auto& scroll = *RNGTK_VIEW(view)->state->scroll;
  const double progress = std::min(
      1.0,
      static_cast<double>(
          gdk_frame_clock_get_frame_time(frameClock) -
          scroll.animationStartTime) /
          kScrollAnimationDurationUs);
  // Ease out: fast at first, settling on the target.
  const double eased = 1 - std::pow(1 - progress, 3);
  gtk_adjustment_set_value(
      horizontalAdjustment(scroll),
      scroll.animationFrom.x +
          (scroll.animationTo.x - scroll.animationFrom.x) * eased);
  gtk_adjustment_set_value(
      verticalAdjustment(scroll),
      scroll.animationFrom.y +
          (scroll.animationTo.y - scroll.animationFrom.y) * eased);
  if (progress >= 1) {
    scroll.animationTickId = 0;
    return G_SOURCE_REMOVE;
  }
  return G_SOURCE_CONTINUE;
}

void rngtk_view_dispose(GObject* object) {
  auto* view = RNGTK_VIEW(object);
  if (auto* scroll = view->state->scroll.get()) {
    stopScrollAnimation(*scroll);
    g_signal_handlers_disconnect_by_data(horizontalAdjustment(*scroll), view);
    g_signal_handlers_disconnect_by_data(verticalAdjustment(*scroll), view);
  }
  while (GtkWidget* child = gtk_widget_get_first_child(GTK_WIDGET(object))) {
    gtk_widget_unparent(child);
  }
  G_OBJECT_CLASS(rngtk_view_parent_class)->dispose(object);
}

void rngtk_view_finalize(GObject* object) {
  auto* state = RNGTK_VIEW(object)->state;
  g_clear_object(&state->textLayout);
  g_clear_object(&state->image.texture);
  gsk_transform_unref(state->transform);
  delete state;
  G_OBJECT_CLASS(rngtk_view_parent_class)->finalize(object);
}

// Views have no size of their own: their parent allocates them the size
// React Native computed. The exception is a ScrollView's content, which
// GtkViewport measures to know how far it scrolls.
void rngtk_view_measure(
    GtkWidget* widget,
    GtkOrientation orientation,
    int /*forSize*/,
    int* minimum,
    int* natural,
    int* /*minimumBaseline*/,
    int* /*naturalBaseline*/) {
  int size = 0;
  if (GTK_IS_VIEWPORT(gtk_widget_get_parent(widget))) {
    const auto& frameSize = RNGTK_VIEW(widget)->state->frame.size;
    size = static_cast<int>(std::ceil(
        orientation == GTK_ORIENTATION_HORIZONTAL ? frameSize.width
                                                  : frameSize.height));
  }
  *minimum = size;
  *natural = size;
}

void rngtk_view_size_allocate(
    GtkWidget* widget,
    int width,
    int height,
    int /*baseline*/) {
  auto* state = RNGTK_VIEW(widget)->state;
  if (state->nativeChild != nullptr) {
    const auto& insets = state->nativeChildInsets;
    graphene_point_t origin{
        static_cast<float>(insets.left), static_cast<float>(insets.top)};
    gtk_widget_allocate(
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
    const auto* childState = RNGTK_VIEW(child)->state;
    const auto& frame = childState->frame;
    // A transform keeps fractional positions, which an allocation rounds.
    const graphene_point_t origin{
        static_cast<float>(frame.origin.x), static_cast<float>(frame.origin.y)};
    GskTransform* transform = gsk_transform_transform(
        gsk_transform_translate(nullptr, &origin), childState->transform);
    gtk_widget_allocate(
        child,
        static_cast<int>(std::ceil(frame.size.width)),
        static_cast<int>(std::ceil(frame.size.height)),
        -1,
        transform);
  }

  if (state->onResize && (width != state->width || height != state->height)) {
    state->width = width;
    state->height = height;
    state->onResize(width, height);
  }
}

void snapshotText(const ViewState& state, GtkSnapshot* snapshot) {
  if (state.textClip) {
    gtk_snapshot_push_clip(snapshot, &*state.textClip);
  }
  gtk_snapshot_save(snapshot);
  gtk_snapshot_translate(snapshot, &state.textOrigin);
  // Every run sets its own color; this is only a fallback.
  constexpr GdkRGBA kBlack{.red = 0, .green = 0, .blue = 0, .alpha = 1};
  gtk_snapshot_append_layout(snapshot, state.textLayout, &kBlack);
  gtk_snapshot_restore(snapshot);
  if (state.textClip) {
    gtk_snapshot_pop(snapshot);
  }
}

// Draws the shadows that go outside the view (`inset` false) or inside its
// border (`inset` true), the last one first.
void snapshotShadows(
    const rngtk::ViewStyle& style,
    const GskRoundedRect& outline,
    bool inset,
    GtkSnapshot* snapshot) {
  GskRoundedRect paddingBox = outline;
  if (inset) {
    gsk_rounded_rect_shrink(
        &paddingBox,
        style.borderWidths[0],
        style.borderWidths[1],
        style.borderWidths[2],
        style.borderWidths[3]);
  }
  for (auto shadow = style.shadows.rbegin(); shadow != style.shadows.rend();
       ++shadow) {
    if (shadow->inset != inset) {
      continue;
    }
    if (inset) {
      gtk_snapshot_append_inset_shadow(
          snapshot,
          &paddingBox,
          &shadow->color,
          shadow->offset.x,
          shadow->offset.y,
          shadow->spreadDistance,
          shadow->blurRadius);
    } else {
      gtk_snapshot_append_outset_shadow(
          snapshot,
          &outline,
          &shadow->color,
          shadow->offset.x,
          shadow->offset.y,
          shadow->spreadDistance,
          shadow->blurRadius);
    }
  }
}

// Where an image of `naturalSize` goes in `box`, as `resizeMode` says.
graphene_rect_t imageRect(
    facebook::react::ImageResizeMode resizeMode,
    const graphene_rect_t& box,
    graphene_size_t naturalSize) {
  using facebook::react::ImageResizeMode;
  const float widthRatio = box.size.width / naturalSize.width;
  const float heightRatio = box.size.height / naturalSize.height;
  float scale = 1;
  switch (resizeMode) {
    case ImageResizeMode::Stretch:
      return box;
    case ImageResizeMode::Repeat:
    case ImageResizeMode::None:
      return {box.origin, naturalSize};
    case ImageResizeMode::Contain:
      scale = std::min(widthRatio, heightRatio);
      break;
    case ImageResizeMode::Center:
      // Contained, but never enlarged.
      scale = std::min({widthRatio, heightRatio, 1.0F});
      break;
    case ImageResizeMode::Cover:
      scale = std::max(widthRatio, heightRatio);
      break;
  }
  const graphene_size_t size{
      naturalSize.width * scale, naturalSize.height * scale};
  return {
      {box.origin.x + (box.size.width - size.width) / 2,
       box.origin.y + (box.size.height - size.height) / 2},
      size};
}

void snapshotImage(
    const ViewState& state,
    const GskRoundedRect& outline,
    float width,
    float height,
    GtkSnapshot* snapshot) {
  const auto& image = state.image;
  const auto& insets = image.insets;
  graphene_rect_t box;
  graphene_rect_init(
      &box,
      static_cast<float>(insets.left),
      static_cast<float>(insets.top),
      width - static_cast<float>(insets.left + insets.right),
      height - static_cast<float>(insets.top + insets.bottom));
  const int pixelWidth = gdk_texture_get_width(image.texture);
  const int pixelHeight = gdk_texture_get_height(image.texture);
  if (box.size.width <= 0 || box.size.height <= 0 || pixelWidth == 0 ||
      pixelHeight == 0) {
    return;
  }
  const graphene_rect_t rect = imageRect(
      image.resizeMode,
      box,
      {static_cast<float>(pixelWidth) / image.scale,
       static_cast<float>(pixelHeight) / image.scale});
  // Trilinear filtering keeps detail when the image is drawn smaller.
  const GskScalingFilter filter = rect.size.width < pixelWidth
      ? GSK_SCALING_FILTER_TRILINEAR
      : GSK_SCALING_FILTER_LINEAR;

  // Inside the border's rounded corners, as CSS clips images, and inside
  // the content box.
  GskRoundedRect paddingBox = outline;
  gsk_rounded_rect_shrink(
      &paddingBox,
      state.style.borderWidths[0],
      state.style.borderWidths[1],
      state.style.borderWidths[2],
      state.style.borderWidths[3]);
  gtk_snapshot_push_rounded_clip(snapshot, &paddingBox);
  gtk_snapshot_push_clip(snapshot, &box);
  if (image.blurRadius > 0) {
    gtk_snapshot_push_blur(snapshot, image.blurRadius);
  }
  if (image.resizeMode == facebook::react::ImageResizeMode::Repeat) {
    gtk_snapshot_push_repeat(snapshot, &box, &rect);
  }
  if (image.tintColor) {
    // The image's alpha masks the color.
    gtk_snapshot_push_mask(snapshot, GSK_MASK_MODE_ALPHA);
    gtk_snapshot_append_scaled_texture(snapshot, image.texture, filter, &rect);
    gtk_snapshot_pop(snapshot);
    gtk_snapshot_append_color(snapshot, &*image.tintColor, &rect);
    gtk_snapshot_pop(snapshot);
  } else {
    gtk_snapshot_append_scaled_texture(snapshot, image.texture, filter, &rect);
  }
  if (image.resizeMode == facebook::react::ImageResizeMode::Repeat) {
    gtk_snapshot_pop(snapshot);
  }
  if (image.blurRadius > 0) {
    gtk_snapshot_pop(snapshot);
  }
  gtk_snapshot_pop(snapshot);
  gtk_snapshot_pop(snapshot);
}

void rngtk_view_snapshot(GtkWidget* widget, GtkSnapshot* snapshot) {
  const auto& state = *RNGTK_VIEW(widget)->state;
  const auto& style = state.style;

  graphene_rect_t bounds;
  graphene_rect_init(
      &bounds,
      0,
      0,
      static_cast<float>(gtk_widget_get_width(widget)),
      static_cast<float>(gtk_widget_get_height(widget)));
  GskRoundedRect outline;
  gsk_rounded_rect_init(
      &outline,
      &bounds,
      &style.cornerRadii[0],
      &style.cornerRadii[1],
      &style.cornerRadii[2],
      &style.cornerRadii[3]);
  // Scales down radii that do not fit, as CSS does.
  gsk_rounded_rect_normalize(&outline);
  const bool rounded = !gsk_rounded_rect_is_rectilinear(&outline);

  // As CSS draws them: outer shadows below the background, and inset ones
  // above it, below the content.
  snapshotShadows(style, outline, /*inset=*/false, snapshot);
  if (style.backgroundColor.alpha > 0) {
    if (rounded) {
      gtk_snapshot_push_rounded_clip(snapshot, &outline);
    }
    gtk_snapshot_append_color(snapshot, &style.backgroundColor, &bounds);
    if (rounded) {
      gtk_snapshot_pop(snapshot);
    }
  }
  snapshotShadows(style, outline, /*inset=*/true, snapshot);

  if (state.image.texture != nullptr) {
    snapshotImage(
        state, outline, bounds.size.width, bounds.size.height, snapshot);
  }

  if (state.textLayout != nullptr) {
    snapshotText(state, snapshot);
  }

  if (style.clipsChildren) {
    gtk_snapshot_push_rounded_clip(snapshot, &outline);
  }
  for (GtkWidget* child = gtk_widget_get_first_child(widget); child != nullptr;
       child = gtk_widget_get_next_sibling(child)) {
    gtk_widget_snapshot_child(widget, child, snapshot);
  }
  if (style.clipsChildren) {
    gtk_snapshot_pop(snapshot);
  }

  // Drawn over the children, as on iOS.
  for (float borderWidth : style.borderWidths) {
    if (borderWidth > 0) {
      gtk_snapshot_append_border(
          snapshot,
          &outline,
          style.borderWidths.data(),
          style.borderColors.data());
      break;
    }
  }
}

} // namespace

static void rngtk_view_class_init(RngtkViewClass* klass) {
  auto* objectClass = G_OBJECT_CLASS(klass);
  objectClass->dispose = rngtk_view_dispose;
  objectClass->finalize = rngtk_view_finalize;

  auto* widgetClass = GTK_WIDGET_CLASS(klass);
  widgetClass->measure = rngtk_view_measure;
  widgetClass->size_allocate = rngtk_view_size_allocate;
  widgetClass->snapshot = rngtk_view_snapshot;
}

static void rngtk_view_init(RngtkView* view) {
  view->state = new ViewState();
}

namespace rngtk {

GtkWidget* createViewWidget(facebook::react::Tag tag) {
  auto* view = RNGTK_VIEW(g_object_new(RNGTK_TYPE_VIEW, nullptr));
  view->state->tag = tag;
  return GTK_WIDGET(view);
}

void insertViewChild(RngtkView* parent, GtkWidget* child, int index) {
  if (auto* scroll = parent->state->scroll.get()) {
    // A ScrollView has one child, its content container.
    gtk_viewport_set_child(scroll->viewport, child);
    return;
  }
  // React children come after the native child, if any.
  GtkWidget* previousSibling = parent->state->nativeChild;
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
  GtkWidget* parent = gtk_widget_get_parent(child);
  if (GTK_IS_VIEWPORT(parent)) {
    gtk_viewport_set_child(GTK_VIEWPORT(parent), nullptr);
  } else if (parent != nullptr) {
    gtk_widget_unparent(child);
  }
}

void setViewPointerEvents(
    RngtkView* view,
    facebook::react::PointerEventsMode pointerEvents) {
  view->state->pointerEvents = pointerEvents;
}

namespace {

// React Native's cursors are CSS's, whose names GTK uses. Null shows the
// parent's cursor.
const char* cursorName(facebook::react::Cursor cursor) {
  using facebook::react::Cursor;
  switch (cursor) {
    case Cursor::Auto:
    // A custom cursor from an image, which React Native does not give.
    case Cursor::Url:
      return nullptr;
    case Cursor::Alias:
      return "alias";
    case Cursor::AllScroll:
      return "all-scroll";
    case Cursor::Cell:
      return "cell";
    case Cursor::ColResize:
      return "col-resize";
    case Cursor::ContextMenu:
      return "context-menu";
    case Cursor::Copy:
      return "copy";
    case Cursor::Crosshair:
      return "crosshair";
    case Cursor::Default:
      return "default";
    case Cursor::EResize:
      return "e-resize";
    case Cursor::EWResize:
      return "ew-resize";
    case Cursor::Grab:
      return "grab";
    case Cursor::Grabbing:
      return "grabbing";
    case Cursor::Help:
      return "help";
    case Cursor::Move:
      return "move";
    case Cursor::NEResize:
      return "ne-resize";
    case Cursor::NESWResize:
      return "nesw-resize";
    case Cursor::NResize:
      return "n-resize";
    case Cursor::NSResize:
      return "ns-resize";
    case Cursor::NWResize:
      return "nw-resize";
    case Cursor::NWSEResize:
      return "nwse-resize";
    case Cursor::NoDrop:
      return "no-drop";
    case Cursor::None:
      return "none";
    case Cursor::NotAllowed:
      return "not-allowed";
    case Cursor::Pointer:
      return "pointer";
    case Cursor::Progress:
      return "progress";
    case Cursor::RowResize:
      return "row-resize";
    case Cursor::SResize:
      return "s-resize";
    case Cursor::SEResize:
      return "se-resize";
    case Cursor::SWResize:
      return "sw-resize";
    case Cursor::Text:
      return "text";
    case Cursor::WResize:
      return "w-resize";
    case Cursor::Wait:
      return "wait";
    case Cursor::ZoomIn:
      return "zoom-in";
    case Cursor::ZoomOut:
      return "zoom-out";
  }
  return nullptr;
}

} // namespace

void setViewCursor(RngtkView* view, facebook::react::Cursor cursor) {
  gtk_widget_set_cursor_from_name(GTK_WIDGET(view), cursorName(cursor));
}

std::optional<HitTestResult> hitTestView(
    RngtkView* view,
    facebook::react::Point point) {
  using facebook::react::PointerEventsMode;

  const auto* state = view->state;
  if (state->pointerEvents == PointerEventsMode::None) {
    return std::nullopt;
  }
  GtkWidget* widget = GTK_WIDGET(view);
  const bool inside = point.x >= 0 && point.y >= 0 &&
      point.x < gtk_widget_get_width(widget) &&
      point.y < gtk_widget_get_height(widget);
  // ScrollViews clip their content.
  if (!inside && (state->style.clipsChildren || state->scroll)) {
    return std::nullopt;
  }

  if (state->pointerEvents != PointerEventsMode::BoxOnly) {
    // GTK knows where each child is, with its transform and any scrolling.
    // A child that cannot be located, such as one scaled to nothing, is not
    // hit.
    const graphene_point_t viewPoint{point.x, point.y};
    const auto hitTestChild =
        [&](GtkWidget* child) -> std::optional<HitTestResult> {
      graphene_point_t childPoint;
      if (child == nullptr || !RNGTK_IS_VIEW(child) ||
          !gtk_widget_compute_point(widget, child, &viewPoint, &childPoint)) {
        return std::nullopt;
      }
      return hitTestView(
          RNGTK_VIEW(child), {.x = childPoint.x, .y = childPoint.y});
    };
    if (state->scroll) {
      // Its one child, the content container.
      if (auto hit =
              hitTestChild(gtk_viewport_get_child(state->scroll->viewport))) {
        return hit;
      }
    } else {
      // The last child is drawn on top.
      for (GtkWidget* child = gtk_widget_get_last_child(widget);
           child != nullptr;
           child = gtk_widget_get_prev_sibling(child)) {
        if (auto hit = hitTestChild(child)) {
          return hit;
        }
      }
    }
  }

  if (inside && state->pointerEvents != PointerEventsMode::BoxNone) {
    return HitTestResult{.tag = state->tag, .point = point};
  }
  return std::nullopt;
}

void setViewFrame(RngtkView* view, const facebook::react::Rect& frame) {
  auto* state = view->state;
  if (state->frame == frame) {
    return;
  }
  state->frame = frame;
  GtkWidget* parent = gtk_widget_get_parent(GTK_WIDGET(view));
  if (GTK_IS_VIEWPORT(parent)) {
    // Its size is what the viewport scrolls over.
    gtk_widget_queue_resize(GTK_WIDGET(view));
  } else if (parent != nullptr) {
    gtk_widget_queue_allocate(parent);
  }
}

void setViewTransform(RngtkView* view, GskTransform* transform) {
  auto* state = view->state;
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
  view->state->style = style;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

GdkRGBA toGdkRGBA(
    const facebook::react::SharedColor& color,
    GdkRGBA undefinedColor) {
  if (!color) {
    return undefinedColor;
  }
  const auto components = facebook::react::colorComponentsFromColor(color);
  return GdkRGBA{
      .red = components.red,
      .green = components.green,
      .blue = components.blue,
      .alpha = components.alpha};
}

void setViewImage(RngtkView* view, const ViewImage& image) {
  auto* state = view->state;
  if (image.texture != nullptr) {
    g_object_ref(image.texture);
  }
  g_clear_object(&state->image.texture);
  state->image = image;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewText(
    RngtkView* view,
    PangoLayout* layout,
    graphene_point_t origin,
    std::optional<graphene_rect_t> clip) {
  auto* state = view->state;
  g_clear_object(&state->textLayout);
  state->textLayout = layout;
  state->textOrigin = origin;
  state->textClip = clip;
  gtk_widget_queue_draw(GTK_WIDGET(view));
}

void setViewNativeChild(RngtkView* view, GtkWidget* child) {
  auto* state = view->state;
  if (state->nativeChild != nullptr) {
    gtk_widget_unparent(state->nativeChild);
  }
  state->nativeChild = child;
  if (child != nullptr) {
    // Below the view's React children.
    gtk_widget_insert_after(child, GTK_WIDGET(view), nullptr);
  }
}

void setViewNativeChildLayout(
    RngtkView* view,
    const facebook::react::EdgeInsets& insets,
    int baseline) {
  auto* state = view->state;
  if (state->nativeChildInsets == insets &&
      state->nativeChildBaseline == baseline) {
    return;
  }
  state->nativeChildInsets = insets;
  state->nativeChildBaseline = baseline;
  gtk_widget_queue_allocate(GTK_WIDGET(view));
}

void makeViewScrollable(RngtkView* view) {
  auto scroll = std::make_unique<ScrollState>();
  scroll->viewport = GTK_VIEWPORT(gtk_viewport_new(nullptr, nullptr));
  scroll->scrolledWindow = GTK_SCROLLED_WINDOW(gtk_scrolled_window_new());
  gtk_scrolled_window_set_child(
      scroll->scrolledWindow, GTK_WIDGET(scroll->viewport));
  setViewNativeChild(view, GTK_WIDGET(scroll->scrolledWindow));
  g_signal_connect(
      horizontalAdjustment(*scroll),
      "value-changed",
      G_CALLBACK(onScrollValueChanged),
      view);
  g_signal_connect(
      verticalAdjustment(*scroll),
      "value-changed",
      G_CALLBACK(onScrollValueChanged),
      view);
  view->state->scroll = std::move(scroll);
}

void setViewScrollOptions(RngtkView* view, const ScrollOptions& options) {
  auto& scroll = *view->state->scroll;
  scroll.horizontal = options.horizontal;
  // EXTERNAL hides the scrollbar without making the view as large as its
  // content, unlike NEVER.
  const auto policy = [](bool scrolls, bool showsIndicator) {
    return scrolls && showsIndicator ? GTK_POLICY_AUTOMATIC
                                     : GTK_POLICY_EXTERNAL;
  };
  gtk_scrolled_window_set_policy(
      scroll.scrolledWindow,
      policy(options.horizontal, options.showsHorizontalIndicator),
      policy(!options.horizontal, options.showsVerticalIndicator));
}

void setViewScrollCallback(
    RngtkView* view,
    std::function<void(const ScrollMetrics&)> callback) {
  view->state->scroll->onScroll = std::move(callback);
}

void scrollViewTo(
    RngtkView* view,
    facebook::react::Point offset,
    bool animated) {
  auto& scroll = *view->state->scroll;
  stopScrollAnimation(scroll);
  if (!animated) {
    gtk_adjustment_set_value(horizontalAdjustment(scroll), offset.x);
    gtk_adjustment_set_value(verticalAdjustment(scroll), offset.y);
    return;
  }
  const auto current = scrollOffset(scroll);
  scroll.animationFrom = {current.x, current.y};
  scroll.animationTo = {offset.x, offset.y};
  GdkFrameClock* frameClock =
      gtk_widget_get_frame_clock(GTK_WIDGET(scroll.scrolledWindow));
  scroll.animationStartTime = frameClock != nullptr
      ? gdk_frame_clock_get_frame_time(frameClock)
      : g_get_monotonic_time();
  scroll.animationTickId = gtk_widget_add_tick_callback(
      GTK_WIDGET(scroll.scrolledWindow), onScrollAnimationTick, view, nullptr);
}

void scrollViewToEnd(RngtkView* view, bool animated) {
  const auto& scroll = *view->state->scroll;
  auto offset = scrollOffset(scroll);
  GtkAdjustment* adjustment = scroll.horizontal ? horizontalAdjustment(scroll)
                                                : verticalAdjustment(scroll);
  const auto end = static_cast<facebook::react::Float>(
      gtk_adjustment_get_upper(adjustment) -
      gtk_adjustment_get_page_size(adjustment));
  (scroll.horizontal ? offset.x : offset.y) = end;
  scrollViewTo(view, offset, animated);
}

void setViewResizeCallback(
    RngtkView* view,
    std::function<void(int width, int height)> callback) {
  view->state->onResize = std::move(callback);
}

} // namespace rngtk
