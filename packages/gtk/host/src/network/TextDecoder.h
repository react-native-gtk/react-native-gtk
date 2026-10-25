#pragma once

#include <gio/gio.h>

#include <string>

namespace rngtk {

// Decodes text into UTF-8, from `charset`, or UTF-8 without one, a chunk at a
// time, as Android's ProgressiveStringDecoder does: a character split between
// chunks waits for the rest. Invalid text becomes replacement characters.
class TextDecoder {
 public:
  explicit TextDecoder(const std::string& charset);
  ~TextDecoder();
  TextDecoder(const TextDecoder&) = delete;
  TextDecoder& operator=(const TextDecoder&) = delete;

  // The text of what was waiting, then `data`; `last` ends the text.
  std::string decode(const char* data, size_t size, bool last);

 private:
  std::string decodeUtf8(bool last);
  std::string convert(bool last);

  // Null for UTF-8.
  GConverter* converter_{nullptr};
  // Bytes that end in a split character.
  std::string pending_;
};

} // namespace rngtk
