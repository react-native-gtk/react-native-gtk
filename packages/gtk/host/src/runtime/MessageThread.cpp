#include "runtime/MessageThread.h"

#include <future>
#include <memory>

namespace rngtk {

namespace {

struct TaskSource {
  GSource source;
  MessageThread* thread;
};

} // namespace

MessageThread::MessageThread(const char* name)
    : context_(g_main_context_new()), loop_(g_main_loop_new(context_, FALSE)) {
  static GSourceFuncs funcs{
      .prepare = nullptr,
      .check = nullptr,
      .dispatch = dispatch,
      .finalize = nullptr};
  source_ = g_source_new(&funcs, sizeof(TaskSource));
  reinterpret_cast<TaskSource*>(source_)->thread = this;
  g_source_set_static_name(source_, "React Native message thread");
  g_source_attach(source_, context_);
  thread_ = g_thread_new(name, run, this);
}

MessageThread::~MessageThread() {
  quitSynchronous();
  g_thread_join(thread_);
  g_source_destroy(source_);
  g_clear_pointer(&source_, g_source_unref);
  g_clear_pointer(&loop_, g_main_loop_unref);
  g_clear_pointer(&context_, g_main_context_unref);
}

gpointer MessageThread::run(gpointer data) {
  auto* thread = static_cast<MessageThread*>(data);
  g_main_context_push_thread_default(thread->context_);
  g_main_loop_run(thread->loop_);
  g_main_context_pop_thread_default(thread->context_);
  // Drops what was queued when it quit, which wakes runOnQueueSync's waiters.
  std::deque<std::function<void()>> tasks;
  {
    std::lock_guard lock(thread->tasksMutex_);
    tasks.swap(thread->tasks_);
  }
  return nullptr;
}

gboolean MessageThread::dispatch(
    GSource* source,
    GSourceFunc /*callback*/,
    gpointer /*data*/) {
  reinterpret_cast<TaskSource*>(source)->thread->runTasks();
  return G_SOURCE_CONTINUE;
}

bool MessageThread::isOnThread() const {
  return g_thread_self() == thread_;
}

void MessageThread::runOnQueue(std::function<void()>&& runnable) {
  {
    std::lock_guard lock(tasksMutex_);
    if (!running_) {
      return;
    }
    tasks_.push_back(std::move(runnable));
  }
  // Thread-safe: makes the source ready, and wakes its context.
  g_source_set_ready_time(source_, 0);
}

void MessageThread::runOnQueueSync(std::function<void()>&& runnable) {
  if (!running_) {
    return;
  }
  if (isOnThread()) {
    runnable();
    return;
  }
  // Released when the task runs, or when it is dropped unrun.
  auto done = std::make_shared<std::promise<void>>();
  auto future = done->get_future();
  auto guard = std::shared_ptr<void>(
      nullptr, [done = std::move(done)](void*) { done->set_value(); });
  runOnQueue([guard = std::move(guard), runnable = std::move(runnable)] {
    runnable();
  });
  future.wait();
}

void MessageThread::quit() {
  {
    std::lock_guard lock(tasksMutex_);
    running_ = false;
  }
  // Thread-safe: the loop ends once the task running, if any, returns.
  g_main_loop_quit(loop_);
}

void MessageThread::quitSynchronous() {
  quit();
  // Once the thread has ended, joining it again returns at once.
  if (!isOnThread()) {
    g_thread_join(g_thread_ref(thread_));
  }
}

void MessageThread::runTasks() {
  std::deque<std::function<void()>> tasks;
  {
    std::lock_guard lock(tasksMutex_);
    tasks.swap(tasks_);
    g_source_set_ready_time(source_, -1);
  }
  for (auto& task : tasks) {
    if (!running_) {
      return;
    }
    task();
  }
}

} // namespace rngtk
