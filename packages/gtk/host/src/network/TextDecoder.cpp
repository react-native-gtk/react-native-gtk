#include "network/TextDecoder.h"

namespace rngtk {

namespace {

// Valid UTF-8 for `size` bytes of `data`, with replacement characters for
// what is invalid.
std::string validUtf8(const char* data, size_t size) {
  gchar* valid = g_utf8_make_valid(data, static_cast<gssize>(size));
  std::string result = valid;
  g_free(valid);
  return result;
}

// The length of the bytes that end `text` in a character it does not hold
// whole, or 0.
size_t splitCharacterLength(const std::string& text) {
  const size_t size = text.size();
  for (size_t back = 1; back <= 4 && back <= size; back++) {
    const auto byte = static_cast<unsigned char>(text[size - back]);
    // A continuation byte: the character starts earlier.
    if ((byte & 0xC0) == 0x80) {
      continue;
    }
    const size_t length = byte >= 0xF0 ? 4
        : byte >= 0xE0                 ? 3
        : byte >= 0xC0                 ? 2
                                       : 1;
    return length > back ? back : 0;
  }
  return 0;
}

} // namespace

TextDecoder::TextDecoder(const std::string& charset) {
  if (charset.empty() || g_ascii_strcasecmp(charset.c_str(), "utf-8") == 0 ||
      g_ascii_strcasecmp(charset.c_str(), "utf8") == 0) {
    return;
  }
  // An unknown charset decodes as UTF-8.
  GCharsetConverter* converter =
      g_charset_converter_new("UTF-8", charset.c_str(), nullptr);
  if (converter != nullptr) {
    g_charset_converter_set_use_fallback(converter, TRUE);
    converter_ = G_CONVERTER(converter);
  }
}

TextDecoder::~TextDecoder() {
  g_clear_object(&converter_);
}

std::string TextDecoder::decode(const char* data, size_t size, bool last) {
  pending_.append(data, size);
  return converter_ != nullptr ? convert(last) : decodeUtf8(last);
}

std::string TextDecoder::decodeUtf8(bool last) {
  const size_t split = last ? 0 : splitCharacterLength(pending_);
  std::string text = validUtf8(pending_.data(), pending_.size() - split);
  pending_.erase(0, pending_.size() - split);
  return text;
}

std::string TextDecoder::convert(bool last) {
  std::string text;
  char buffer[4096];
  size_t offset = 0;
  while (true) {
    gsize read = 0;
    gsize written = 0;
    GError* error = nullptr;
    const auto result = g_converter_convert(
        converter_,
        pending_.data() + offset,
        pending_.size() - offset,
        buffer,
        sizeof(buffer),
        last ? G_CONVERTER_INPUT_AT_END : G_CONVERTER_NO_FLAGS,
        &read,
        &written,
        &error);
    offset += read;
    text.append(buffer, written);
    if (result == G_CONVERTER_ERROR) {
      // The rest is a split character, which waits for the next chunk, or
      // text the charset cannot hold.
      const bool split =
          g_error_matches(error, G_IO_ERROR, G_IO_ERROR_PARTIAL_INPUT);
      g_error_free(error);
      if (!split || last) {
        text += validUtf8(pending_.data() + offset, pending_.size() - offset);
        offset = pending_.size();
      }
      break;
    }
    if (result == G_CONVERTER_FINISHED || offset == pending_.size()) {
      break;
    }
  }
  pending_.erase(0, offset);
  return validUtf8(text.data(), text.size());
}

} // namespace rngtk
