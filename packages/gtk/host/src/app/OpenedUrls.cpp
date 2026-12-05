#include "app/OpenedUrls.h"

#include <utility>

namespace rngtk {

// The receiver gets URLs under the lock, which keeps them in order between
// threads: it must not call back.
void OpenedUrls::deliver() {
  if (held_.empty()) {
    return;
  }
  if (auto receiver = receiver_.lock()) {
    receiver->urlsOpened(std::exchange(held_, {}));
  }
}

void OpenedUrls::open(std::vector<std::string> urls, bool launching) {
  std::scoped_lock lock(mutex_);
  auto first = urls.begin();
  if (launching && first != urls.end()) {
    initialUrl_ = std::move(*first);
    ++first;
  }
  held_.insert(
      held_.end(),
      std::make_move_iterator(first),
      std::make_move_iterator(urls.end()));
  deliver();
}

std::optional<std::string> OpenedUrls::initialUrl() const {
  std::scoped_lock lock(mutex_);
  return initialUrl_;
}

void OpenedUrls::setReceiver(std::weak_ptr<Receiver> receiver) {
  std::scoped_lock lock(mutex_);
  receiver_ = std::move(receiver);
  deliver();
}

} // namespace rngtk
