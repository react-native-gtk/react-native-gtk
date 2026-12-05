#pragma once

#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <vector>

namespace rngtk {

// The URIs of the files and URLs the app is opened with, from its command
// line or the desktop (GApplication's open), which the React instance's
// Linking reads, as iOS's RCTLinkingManager reads the launch's and its
// app delegate's: the first URI the app launches with is its initial URL,
// kept across reloads, and every other one, of that launch or a later one,
// goes to the receiver, JavaScript's Linking once it listens, held until
// there is one. Any thread.
class OpenedUrls {
 public:
  // The React instance's, in the host's context container.
  static constexpr const char* kContextContainerKey = "rngtk.OpenedUrls";

  class Receiver {
   public:
    virtual ~Receiver() = default;
    // URIs opened after the initial URL, in order. Any thread, with the
    // OpenedUrls locked: it must not call it.
    virtual void urlsOpened(std::vector<std::string> urls) = 0;
  };

  // Opened with `urls`, as the app `launching` with them shows its window
  // for the first time, or as it runs. Main thread.
  void open(std::vector<std::string> urls, bool launching);

  std::optional<std::string> initialUrl() const;

  // The receiver of the URLs held and of those opened from now on, in place
  // of the last. Held weakly, as a WindowState observer: while it is gone,
  // as the React instance reloads, the URLs wait for the next.
  void setReceiver(std::weak_ptr<Receiver> receiver);

 private:
  // Hands the URLs held to the receiver, if there is one. Locked.
  void deliver();

  mutable std::mutex mutex_;
  std::optional<std::string> initialUrl_;
  std::vector<std::string> held_;
  std::weak_ptr<Receiver> receiver_;
};

} // namespace rngtk
