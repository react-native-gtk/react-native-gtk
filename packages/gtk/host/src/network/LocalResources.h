#pragma once

#include <glib.h>

#include <string>

namespace rngtk {

// Decodes a data URI's payload, data:[<media type>][;base64],<data>, and
// sets `mediaType` to its media type. Returns null for an invalid URI.
GBytes* dataUriBytes(const std::string& uri, std::string& mediaType);

// Whether fetch and XMLHttpRequest read `uri` here rather than with HTTP: a
// file URI, or a data URI.
bool isLocalResource(const std::string& uri);

// Reads a local resource, or a file by path, as form data's files may give,
// and sets `contentType` to its type, if known. Returns null, and sets
// `error`, when it cannot. Blocks: call off the network thread.
GBytes* readLocalResource(
    const std::string& uri,
    std::string& contentType,
    std::string& error);

} // namespace rngtk
