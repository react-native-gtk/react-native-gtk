#include "network/HttpCache.h"

#include <glib.h>

namespace {

// How long after the session's last request ended the cache writes its
// index, which lists the responses it keeps: once requests pause, rather
// than after each.
constexpr guint kIndexDelaySeconds = 2;

// Whether a response's Vary names only Accept-Encoding, which every request
// of the session sends alike, as libsoup sets it.
bool variesOnlyByEncoding(const char* vary) {
  bool onlyEncoding = true;
  g_auto(GStrv) names = g_strsplit(vary, ",", -1);
  for (gchar** name = names; *name != nullptr; ++name) {
    g_strstrip(*name);
    if (**name != '\0' && g_ascii_strcasecmp(*name, "Accept-Encoding") != 0) {
      onlyEncoding = false;
    }
  }
  return onlyEncoding;
}

} // namespace

G_BEGIN_DECLS

#define RNGTK_TYPE_HTTP_CACHE (rngtk_http_cache_get_type())
G_DECLARE_FINAL_TYPE(
    RngtkHttpCache,
    rngtk_http_cache,
    RNGTK,
    HTTP_CACHE,
    SoupCache)

G_END_DECLS

// libsoup's cache, but for responses it can't tell apart (getCacheability).
struct _RngtkHttpCache {
  SoupCache parent_instance;
  // Writes the index, once requests pause.
  GSource* indexWrite;
};

G_DEFINE_FINAL_TYPE(RngtkHttpCache, rngtk_http_cache, SOUP_TYPE_CACHE)

namespace {

// libsoup's, but for responses that vary by a request header other than
// Accept-Encoding: libsoup keeps one response for a URL, and would give it
// for a request it doesn't match, as one with another Authorization or
// Accept-Language. Such a response replaces none, and goes uncached.
SoupCacheability getCacheability(SoupCache* cache, SoupMessage* message) {
  SoupCacheability cacheability =
      SOUP_CACHE_CLASS(rngtk_http_cache_parent_class)
          ->get_cacheability(cache, message);
  if ((cacheability & SOUP_CACHE_CACHEABLE) == 0) {
    return cacheability;
  }
  const char* vary = soup_message_headers_get_list(
      soup_message_get_response_headers(message), "Vary");
  return vary == nullptr || variesOnlyByEncoding(vary)
      ? cacheability
      : static_cast<SoupCacheability>(
            SOUP_CACHE_UNCACHEABLE | SOUP_CACHE_INVALIDATES);
}

void scheduleIndexWrite(RngtkHttpCache* self) {
  if (self->indexWrite != nullptr) {
    g_source_destroy(self->indexWrite);
    g_source_unref(self->indexWrite);
  }
  self->indexWrite = g_timeout_source_new_seconds(kIndexDelaySeconds);
  g_source_set_callback(
      self->indexWrite,
      [](gpointer data) -> gboolean {
        auto* self = RNGTK_HTTP_CACHE(data);
        // What is still being written stays out until the next write.
        soup_cache_dump(SOUP_CACHE(self));
        g_clear_pointer(&self->indexWrite, g_source_unref);
        return G_SOURCE_REMOVE;
      },
      self,
      nullptr);
  // On the session's thread, whose context is its thread default.
  g_source_attach(self->indexWrite, g_main_context_get_thread_default());
}

void onRequestUnqueued(
    SoupSession* /*session*/,
    SoupMessage* /*message*/,
    gpointer cache) {
  scheduleIndexWrite(RNGTK_HTTP_CACHE(cache));
}

} // namespace

static void rngtk_http_cache_init(RngtkHttpCache* /*self*/) {}

static void rngtk_http_cache_dispose(GObject* object) {
  auto* self = RNGTK_HTTP_CACHE(object);
  if (self->indexWrite != nullptr) {
    g_source_destroy(self->indexWrite);
    g_clear_pointer(&self->indexWrite, g_source_unref);
  }
  G_OBJECT_CLASS(rngtk_http_cache_parent_class)->dispose(object);
}

static void rngtk_http_cache_class_init(RngtkHttpCacheClass* klass) {
  G_OBJECT_CLASS(klass)->dispose = rngtk_http_cache_dispose;
  SOUP_CACHE_CLASS(klass)->get_cacheability = getCacheability;
}

namespace rngtk {

void addHttpCache(SoupSession* session, const std::string& directory) {
  // Only the app's: it keeps responses meant for its user alone.
  g_autoptr(SoupCache) cache = SOUP_CACHE(g_object_new(
      RNGTK_TYPE_HTTP_CACHE,
      "cache-dir",
      directory.c_str(),
      "cache-type",
      SOUP_CACHE_SINGLE_USER,
      nullptr));
  // At libsoup's default size, 50 MB, which Android's disk caches for HTTP
  // and for images come to together.
  soup_cache_load(cache);
  soup_session_add_feature(session, SOUP_SESSION_FEATURE(cache));
  g_signal_connect_object(
      session,
      "request-unqueued",
      G_CALLBACK(onRequestUnqueued),
      cache,
      static_cast<GConnectFlags>(0));
}

} // namespace rngtk
