#include "devsupport/FrameTimingsObserver.h"

#include "app/AppWindow.h"

#include <glycin.h>
#include <oscompat/OSCompat.h>

#include <chrono>

namespace rngtk {

using namespace facebook::react;

namespace {

// As iOS and Android encode them.
constexpr uint8_t kJpegQuality = 80;

// A time of GLib's monotonic clock, which std::chrono::steady_clock, React
// Native's, reads too.
HighResTimeStamp fromMonotonicTime(gint64 microseconds) {
  return HighResTimeStamp::fromChronoSteadyClockTimePoint(
      std::chrono::steady_clock::time_point(
          std::chrono::microseconds(microseconds)));
}

GtkWidget* activeWidget(const Windows& windows) {
  AppWindow* active = windows.activeWindow();
  return active != nullptr ? GTK_WIDGET(active->window()) : nullptr;
}

} // namespace

// What an encoding takes to its end: the observer, if it's still there.
struct FrameTimingsObserver::Encoding {
  std::weak_ptr<FrameTimingsObserver> observer;
  FrameTimingSequence frame;
};

std::shared_ptr<FrameTimingsObserver> FrameTimingsObserver::create(
    const std::shared_ptr<const Windows>& windows,
    bool screenshotsEnabled,
    std::function<void(FrameTimingSequence)> record) {
  auto observer = std::make_shared<FrameTimingsObserver>(
      screenshotsEnabled, std::move(record));
  windows->addObserver(observer);
  observer->follow(activeWidget(*windows));
  // A first frame, of no length, as Android and iOS start with: DevTools
  // takes each frame to last until the next one.
  const auto now = HighResTimeStamp::now();
  observer->onFrame(now, now, HighResDuration::zero());
  return observer;
}

FrameTimingsObserver::FrameTimingsObserver(
    bool screenshotsEnabled,
    std::function<void(FrameTimingSequence)> record)
    : screenshotsEnabled_(screenshotsEnabled), record_(std::move(record)) {}

FrameTimingsObserver::~FrameTimingsObserver() {
  follow(nullptr);
  g_cancellable_cancel(cancellable_);
  g_clear_object(&cancellable_);
  // Frames not recorded yet go with the recording, as on Android and iOS.
  g_clear_handle_id(&recordSource_, g_source_remove);
}

void FrameTimingsObserver::windowsChanged(const Windows& windows) {
  follow(activeWidget(windows));
}

void FrameTimingsObserver::follow(GtkWidget* widget) {
  if (widget == widget_) {
    return;
  }
  if (afterPaintId_ != 0) {
    g_signal_handler_disconnect(frameClock_, afterPaintId_);
    afterPaintId_ = 0;
  }
  g_clear_object(&frameClock_);
  widget_ = widget;
  // A window has its clock once it's realized, as the active one is.
  GdkFrameClock* frameClock =
      widget != nullptr ? gtk_widget_get_frame_clock(widget) : nullptr;
  if (frameClock == nullptr) {
    return;
  }
  frameClock_ = GDK_FRAME_CLOCK(g_object_ref(frameClock));
  afterPaintId_ = g_signal_connect(
      frameClock_, "after-paint", G_CALLBACK(onAfterPaint), this);
}

void FrameTimingsObserver::onAfterPaint(GdkFrameClock* clock, gpointer data) {
  const gint64 frameTime = gdk_frame_clock_get_frame_time(clock);
  gint64 refreshInterval = 0;
  gdk_frame_clock_get_refresh_info(clock, frameTime, &refreshInterval, nullptr);
  static_cast<FrameTimingsObserver*>(data)->onFrame(
      fromMonotonicTime(frameTime),
      fromMonotonicTime(g_get_monotonic_time()),
      HighResDuration::fromNanoseconds(refreshInterval * 1000));
}

void FrameTimingsObserver::onFrame(
    HighResTimeStamp begin,
    HighResTimeStamp end,
    HighResDuration vsyncInterval) {
  FrameTimingSequence frame(
      nextFrameId_++,
      oscompat::getCurrentThreadId(),
      begin,
      end,
      std::nullopt,
      vsyncInterval);
  auto pixels = screenshotsEnabled_ ? capture() : std::nullopt;
  if (!pixels) {
    emit(std::move(frame));
    return;
  }
  Shot shot{.frame = std::move(frame), .pixels = std::move(*pixels)};
  if (!encoding_) {
    encode(std::move(shot));
    return;
  }
  if (waiting_) {
    emit(std::move(waiting_->frame));
  }
  waiting_ = std::move(shot);
}

std::optional<FrameTimingsObserver::Pixels> FrameTimingsObserver::capture()
    const {
  if (widget_ == nullptr) {
    return std::nullopt;
  }
  const int width = gtk_widget_get_width(widget_);
  const int height = gtk_widget_get_height(widget_);
  GskRenderer* renderer = gtk_native_get_renderer(GTK_NATIVE(widget_));
  if (width <= 0 || height <= 0 || renderer == nullptr) {
    return std::nullopt;
  }
  g_autoptr(GdkPaintable) paintable = gtk_widget_paintable_new(widget_);
  GtkSnapshot* snapshot = gtk_snapshot_new();
  gdk_paintable_snapshot(paintable, snapshot, width, height);
  g_autoptr(GskRenderNode) node = gtk_snapshot_free_to_node(snapshot);
  if (node == nullptr) {
    return std::nullopt;
  }
  graphene_rect_t bounds;
  graphene_rect_init(
      &bounds, 0, 0, static_cast<float>(width), static_cast<float>(height));
  g_autoptr(GdkTexture) texture =
      gsk_renderer_render_texture(renderer, node, &bounds);
  g_autoptr(GdkTextureDownloader) downloader =
      gdk_texture_downloader_new(texture);
  gdk_texture_downloader_set_format(downloader, GDK_MEMORY_R8G8B8);
  gsize stride = 0;
  GRef<GBytes, g_bytes_unref> bytes(
      gdk_texture_downloader_download_bytes(downloader, &stride));
  return Pixels{
      .bytes = std::move(bytes),
      .width = gdk_texture_get_width(texture),
      .height = gdk_texture_get_height(texture),
      .stride = stride};
}

void FrameTimingsObserver::encode(Shot shot) {
  g_autoptr(GError) error = nullptr;
  g_autoptr(GlyCreator) creator = gly_creator_new("image/jpeg", &error);
  g_autoptr(GlyNewFrame) newFrame = creator != nullptr
      ? gly_creator_add_frame_with_stride(
            creator,
            static_cast<uint32_t>(shot.pixels.width),
            static_cast<uint32_t>(shot.pixels.height),
            static_cast<uint32_t>(shot.pixels.stride),
            GLY_MEMORY_R8G8B8,
            shot.pixels.bytes.get(),
            &error)
      : nullptr;
  // A frame it can't encode goes without its screenshot, as on Android and
  // iOS.
  if (newFrame == nullptr) {
    warnOnce(error);
    emit(std::move(shot.frame));
    return;
  }
  gly_creator_set_encoding_quality(creator, kJpegQuality);
  encoding_ = true;
  gly_creator_create_async(
      creator,
      cancellable_,
      onEncoded,
      new Encoding{
          .observer = weak_from_this(), .frame = std::move(shot.frame)});
}

void FrameTimingsObserver::onEncoded(
    GObject* source,
    GAsyncResult* result,
    gpointer data) {
  std::unique_ptr<Encoding> encoding(static_cast<Encoding*>(data));
  g_autoptr(GError) error = nullptr;
  g_autoptr(GlyEncodedImage) image =
      gly_creator_create_finish(GLY_CREATOR(source), result, &error);
  auto self = encoding->observer.lock();
  if (!self) {
    return;
  }
  g_autoptr(GBytes) bytes =
      image != nullptr ? gly_encoded_image_get_data(image) : nullptr;
  if (bytes != nullptr) {
    gsize size = 0;
    const auto* begin =
        static_cast<const uint8_t*>(g_bytes_get_data(bytes, &size));
    encoding->frame.screenshot.emplace(begin, begin + size);
  } else {
    self->warnOnce(error);
  }
  self->emit(std::move(encoding->frame));
  self->encoding_ = false;
  if (auto waiting = std::exchange(self->waiting_, std::nullopt)) {
    self->encode(std::move(*waiting));
  }
}

// Once a recording, as what fails for one frame fails for the others.
void FrameTimingsObserver::warnOnce(const GError* error) {
  if (!std::exchange(warned_, true)) {
    g_warning(
        "Could not encode a frame's screenshot for DevTools: %s",
        error != nullptr ? error->message : "unknown error");
  }
}

void FrameTimingsObserver::emit(FrameTimingSequence frame) {
  toRecord_.push_back(std::move(frame));
  if (recordSource_ == 0) {
    recordSource_ = g_idle_add_once(
        [](gpointer data) {
          auto* self = static_cast<FrameTimingsObserver*>(data);
          self->recordSource_ = 0;
          for (auto& frame : std::exchange(self->toRecord_, {})) {
            self->record_(std::move(frame));
          }
        },
        this);
  }
}

} // namespace rngtk
