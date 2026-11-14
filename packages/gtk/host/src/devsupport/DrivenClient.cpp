#include "devsupport/DrivenClient.h"

#include "devsupport/Frames.h"

#include <gdk/wayland/gdkwayland.h>
#include <rngtk-driven-v1-client-protocol.h>

#include <cstring>
#include <utility>

namespace rngtk {

namespace {

// How soon a timer must be due for settling to wait for it: Pressable's
// delays and the like. Later ones are the screen's business.
constexpr gint64 kTimerHorizonUs = 300 * G_TIME_SPAN_MILLISECOND;
// How often settling looks again at what it can't be told of, such as an
// image's load ending, while it waits for it.
constexpr guint kRecheckMs = 16;

} // namespace

struct DrivenClient::State : std::enable_shared_from_this<State> {
  explicit State(Probes probes) : probes(std::move(probes)) {}

  Probes probes;
  wl_display* display{nullptr};
  wl_registry* registry{nullptr};
  rngtk_driven_v1* driven{nullptr};

  // The settling asked for, until the app answers.
  struct Settle {
    uint32_t serial;
    // When its time is up, on the monotonic clock.
    gint64 deadline;
    // How many commits there were as the round started.
    uint64_t commits{0};
  };
  std::optional<Settle> settle;
  // Which round runs, so that what an earlier one waited for, ending late,
  // goes no further.
  uint64_t round{0};
  // The source the round waits on, if any.
  guint source{0};

  void bind(uint32_t name) {
    driven = static_cast<rngtk_driven_v1*>(
        wl_registry_bind(registry, name, &rngtk_driven_v1_interface, 1));
    static const rngtk_driven_v1_listener listener{
        .settle =
            [](void* data,
               rngtk_driven_v1* /*driven*/,
               uint32_t serial,
               uint32_t timeout) {
              static_cast<State*>(data)->onSettle(serial, timeout);
            },
    };
    rngtk_driven_v1_add_listener(driven, &listener, this);
  }

  // Asked to settle: once GDK has handled the input before, at idle, below
  // its events' priority.
  void onSettle(uint32_t serial, uint32_t timeoutMs) {
    stopWaiting();
    settle = Settle{
        .serial = serial,
        .deadline = g_get_monotonic_time() +
            static_cast<gint64>(timeoutMs) * G_TIME_SPAN_MILLISECOND};
    waitThen(G_PRIORITY_DEFAULT_IDLE, 0, &State::startRound);
  }

  // Runs `next` once, at `priority`, after `delayMs`, in the round that
  // runs as it does.
  void waitThen(int priority, guint delayMs, void (State::*next)()) {
    struct Wait {
      std::weak_ptr<State> state;
      uint64_t round;
      void (State::*next)();
    };
    auto* wait = new Wait{weak_from_this(), round, next};
    source = g_timeout_add_full(
        priority,
        delayMs,
        [](gpointer data) -> gboolean {
          const auto& wait = *static_cast<Wait*>(data);
          auto state = wait.state.lock();
          if (state && state->round == wait.round) {
            state->source = 0;
            ((*state).*wait.next)();
          }
          return G_SOURCE_REMOVE;
        },
        wait,
        [](gpointer data) { delete static_cast<Wait*>(data); });
  }

  void stopWaiting() {
    ++round;
    if (source != 0) {
      g_source_remove(source);
      source = 0;
    }
  }

  // Lets JavaScript run what was queued for it, until the deadline.
  void startRound() {
    stopWaiting();
    settle->commits = probes.commitCount();
    const uint64_t thisRound = round;
    probes.runWhenJavaScriptIdle(
        [weakState = weak_from_this(), thisRound] {
          if (auto state = weakState.lock();
              state && state->round == thisRound) {
            state->afterJavaScript();
          }
        });
    waitThen(G_PRIORITY_DEFAULT, msUntilDeadline(), &State::onJavaScriptLate);
  }

  void onJavaScriptLate() {
    answer(RNGTK_DRIVEN_V1_PENDING_JAVASCRIPT);
  }

  // JavaScript has run what was queued for it: waits for what is due soon,
  // or draws.
  void afterJavaScript() {
    stopWaiting();
    const gint64 now = g_get_monotonic_time();
    uint32_t pending = 0;
    guint delayMs = kRecheckMs;
    if (auto next = probes.nextTimerFireTime();
        next && *next - now <= kTimerHorizonUs) {
      pending |= RNGTK_DRIVEN_V1_PENDING_TIMER;
      // Just after it fires.
      delayMs = static_cast<guint>(
          std::max<gint64>(*next - now, 0) / G_TIME_SPAN_MILLISECOND + 1);
    }
    if (probes.hasPendingMounts()) {
      pending |= RNGTK_DRIVEN_V1_PENDING_MOUNTING;
      delayMs = std::min(delayMs, kRecheckMs);
    }
    if (probes.imagesLoading()) {
      pending |= RNGTK_DRIVEN_V1_PENDING_IMAGES;
      delayMs = std::min(delayMs, kRecheckMs);
    }
    if (pending == 0) {
      drawWindows();
    } else if (now >= settle->deadline) {
      answer(pending);
    } else {
      waitThen(
          G_PRIORITY_DEFAULT,
          std::min(delayMs, msUntilDeadline()),
          &State::startRound);
    }
  }

  // Draws every window that shows, and ends the round once the frames have
  // reached the compositor.
  void drawWindows() {
    auto windows = std::make_shared<int>(0);
    auto drawn = [weakState = weak_from_this(), thisRound = round, windows] {
      if (--*windows > 0) {
        return;
      }
      if (auto state = weakState.lock(); state && state->round == thisRound) {
        state->afterDraw();
      }
    };
    GListModel* toplevels = gtk_window_get_toplevels();
    for (guint i = 0; i < g_list_model_get_n_items(toplevels); ++i) {
      auto* window = GTK_WIDGET(g_list_model_get_item(toplevels, i));
      if (gtk_widget_get_mapped(window)) {
        ++*windows;
        onceNextFrameShows(window, drawn);
      }
      g_object_unref(window);
    }
    if (*windows == 0) {
      afterDraw();
    }
  }

  // A round in which nothing more was committed is the last.
  void afterDraw() {
    if (probes.commitCount() != settle->commits &&
        g_get_monotonic_time() < settle->deadline) {
      startRound();
      return;
    }
    answer(0);
  }

  void answer(uint32_t pending) {
    stopWaiting();
    if (probes.networkInFlight()) {
      pending |= RNGTK_DRIVEN_V1_PENDING_NETWORK;
    }
    rngtk_driven_v1_settled(driven, settle->serial, pending);
    settle.reset();
    wl_display_flush(display);
  }

  guint msUntilDeadline() const {
    const gint64 left = settle->deadline - g_get_monotonic_time();
    return static_cast<guint>(std::max<gint64>(left, 0) / G_TIME_SPAN_MILLISECOND);
  }
};

DrivenClient::DrivenClient(Probes probes)
    : state_(std::make_shared<State>(std::move(probes))) {
  GdkDisplay* display = gdk_display_get_default();
  if (!GDK_IS_WAYLAND_DISPLAY(display)) {
    return;
  }
  state_->display = gdk_wayland_display_get_wl_display(display);
  // On GDK's own queue, which it dispatches in order with the input.
  state_->registry = wl_display_get_registry(state_->display);
  static const wl_registry_listener listener{
      .global =
          [](void* data,
             wl_registry* /*registry*/,
             uint32_t name,
             const char* interface,
             uint32_t /*version*/) {
            auto* state = static_cast<State*>(data);
            if (state->driven == nullptr &&
                std::strcmp(interface, rngtk_driven_v1_interface.name) == 0) {
              state->bind(name);
            }
          },
      .global_remove =
          [](void* /*data*/, wl_registry* /*registry*/, uint32_t /*name*/) {},
  };
  wl_registry_add_listener(state_->registry, &listener, state_.get());
}

DrivenClient::~DrivenClient() {
  state_->stopWaiting();
  if (state_->driven != nullptr) {
    rngtk_driven_v1_destroy(state_->driven);
  }
  if (state_->registry != nullptr) {
    wl_registry_destroy(state_->registry);
  }
}

void DrivenClient::start(GtkWidget* surfaceView) {
  if (state_->registry == nullptr) {
    return;
  }
  // After the commit of the frame that drew them, which the next frame's
  // start follows.
  whenFirstDrawn(surfaceView, [surfaceView, weakState = std::weak_ptr(state_)] {
    onceNextFrameShows(surfaceView, [weakState] {
      auto state = weakState.lock();
      if (state && state->driven != nullptr) {
        rngtk_driven_v1_ready(state->driven);
        wl_display_flush(state->display);
      }
    });
  });
}

} // namespace rngtk
