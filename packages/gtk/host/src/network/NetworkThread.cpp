#include "network/NetworkThread.h"

#include "MainThread.h"

#include <future>
#include <mutex>
#include <thread>

namespace rngtk {

namespace {

struct State {
  GMainContext* context;
  SoupSession* session{nullptr};
};

// Started on first use, and lives as long as the process.
State& state() {
  static State* state = [] {
    auto* state = new State{.context = g_main_context_new()};
    std::promise<void> started;
    std::thread([state, &started] {
      g_main_context_push_thread_default(state->context);
      // libsoup binds the session to the thread's default context.
      state->session = soup_session_new();
      GMainLoop* loop = g_main_loop_new(state->context, FALSE);
      started.set_value();
      g_main_loop_run(loop);
    }).detach();
    started.get_future().wait();
    return state;
  }();
  return *state;
}

} // namespace

void NetworkThread::post(std::function<void()> task) {
  runInContext(state().context, std::move(task));
}

void NetworkThread::postAndWait(std::function<void()> task) {
  if (g_main_context_is_owner(state().context)) {
    task();
    return;
  }
  std::promise<void> done;
  post([&task, &done] {
    task();
    done.set_value();
  });
  done.get_future().wait();
}

SoupSession* NetworkThread::session() {
  return state().session;
}

} // namespace rngtk
