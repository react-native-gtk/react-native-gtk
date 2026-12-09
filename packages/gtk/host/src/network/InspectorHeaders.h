#pragma once

#include "network/HttpRequest.h"

#include <react/networking/NetworkTypes.h>

#include <libsoup/soup.h>

namespace rngtk {

// Headers as React Native's NetworkReporter takes them, for DevTools' Network
// panel: a map, with the values of a repeated header joined, as Android joins
// them.
inline facebook::react::Headers inspectorHeaders(const HttpHeaders& headers) {
  facebook::react::Headers result;
  for (const auto& [name, value] : headers) {
    auto [entry, inserted] = result.try_emplace(name, value);
    if (!inserted) {
      entry->second += ", " + value;
    }
  }
  return result;
}

inline facebook::react::Headers inspectorHeaders(
    SoupMessageHeaders* headers) {
  facebook::react::Headers result;
  SoupMessageHeadersIter iter;
  soup_message_headers_iter_init(&iter, headers);
  const char* name = nullptr;
  const char* value = nullptr;
  while (soup_message_headers_iter_next(&iter, &name, &value)) {
    auto [entry, inserted] = result.try_emplace(name, value);
    if (!inserted) {
      entry->second += std::string(", ") + value;
    }
  }
  return result;
}

} // namespace rngtk
