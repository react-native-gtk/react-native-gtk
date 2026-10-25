#pragma once

#include <cxxreact/MessageQueueThread.h>
#include <glib.h>

#include <atomic>
#include <deque>
#include <functional>
#include <mutex>

namespace rngtk {

using namespace facebook::react;

// A thread that runs tasks in the order they are queued, as React Native's
// JavaScript thread: a GLib main loop on a main context of its own, as iOS's
// RCTMessageThread is a run loop and Android's a Looper. The context is the
// thread's default, for what it attaches sources to.
class MessageThread : public MessageQueueThread {
 public:
  // `name` names the thread, at most 15 characters.
  explicit MessageThread(const char* name);
  // Quits, if it has not, and waits for the thread to end. Destroy it off
  // its thread.
  ~MessageThread() override;
  MessageThread(const MessageThread&) = delete;
  MessageThread& operator=(const MessageThread&) = delete;

  // Queues `runnable`. Any thread.
  void runOnQueue(std::function<void()>&& runnable) override;
  // Runs `runnable` and waits for it: at once on this thread. Returns without
  // running it once the thread quits.
  void runOnQueueSync(std::function<void()>&& runnable) override;
  // Runs no more tasks once the one running returns, without waiting for it.
  // The tasks left in the queue are dropped on this thread. Any thread.
  void quit();
  // Quits, and waits for the task running, unless called on this thread.
  void quitSynchronous() override;

 private:
  static gpointer run(gpointer data);
  static gboolean
  dispatch(GSource* source, GSourceFunc callback, gpointer data);

  bool isOnThread() const;
  // Runs the queued tasks, until the thread quits.
  void runTasks();

  GMainContext* context_;
  GMainLoop* loop_;
  // Ready while tasks are queued.
  GSource* source_;
  GThread* thread_;
  std::atomic<bool> running_{true};
  std::deque<std::function<void()>> tasks_;
  std::mutex tasksMutex_;
};

} // namespace rngtk
