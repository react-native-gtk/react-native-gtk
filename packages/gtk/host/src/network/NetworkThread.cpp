#include "network/NetworkThread.h"

#include "network/HttpCache.h"
#include "runtime/MainThread.h"

#include <future>
#include <thread>

namespace rngtk {

namespace {

struct State {
  GMainContext* context;
  SoupSession* session{nullptr};
};

constexpr int kMaxConnectionsPerHost = 6;

// Started on first use, and lives as long as the process.
State& state() {
  static State* state = [] {
    auto* state = new State{.context = g_main_context_new()};
    std::promise<void> started;
    std::thread([state, &started] {
      g_main_context_push_thread_default(state->context);
      // libsoup binds the session to the thread's default context.
      // More connections to a host than libsoup's 2, which one slow request
      // and a few images would use up, holding back every other request: as
      // many as browsers open, and Android's and iOS's stacks are near.
      state->session = soup_session_new_with_options(
          "max-conns-per-host", kMaxConnectionsPerHost, nullptr);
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

void NetworkThread::runBlocking(
    std::function<void()> work,
    std::function<void()> done) {
  struct Steps {
    std::function<void()> work;
    std::function<void()> done;
  };
  // The task returns to the network thread's context, its thread default.
  g_autoptr(GTask) task = g_task_new(
      nullptr,
      nullptr,
      [](GObject* /*source*/, GAsyncResult* result, gpointer /*data*/) {
        static_cast<Steps*>(g_task_get_task_data(G_TASK(result)))->done();
      },
      nullptr);
  g_task_set_task_data(
      task, new Steps{std::move(work), std::move(done)}, [](gpointer steps) {
        delete static_cast<Steps*>(steps);
      });
  g_task_run_in_thread(
      task,
      [](GTask* task,
         gpointer /*source*/,
         gpointer steps,
         GCancellable* /*cancellable*/) {
        static_cast<Steps*>(steps)->work();
        g_task_return_boolean(task, TRUE);
      });
}

void NetworkThread::keepCookiesIn(const std::string& file) {
  post([file] {
    g_autofree gchar* directory = g_path_get_dirname(file.c_str());
    g_mkdir_with_parents(directory, 0700);
    g_autoptr(SoupCookieJar) jar = soup_cookie_jar_db_new(file.c_str(), FALSE);
    soup_session_add_feature(session(), SOUP_SESSION_FEATURE(jar));
  });
}

void NetworkThread::cacheResponsesIn(const std::string& directory) {
  post([directory] { addHttpCache(session(), directory); });
}

SoupSession* NetworkThread::session() {
  return state().session;
}

} // namespace rngtk
