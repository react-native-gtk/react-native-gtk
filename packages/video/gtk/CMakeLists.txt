# The video package, which apps link: rngtk::video, built with the host it
# links, rngtk::host, its codegen library, react_codegen_RNGtkVideoSpec, which
# autolink-gtk generates, and GStreamer and its GstPlay, which GNOME's runtime
# has, 1.28 from GNOME 51, with its GTK 4 sink, gtk4paintablesink, which it
# loads at run time.

find_package(PkgConfig REQUIRED)
pkg_check_modules(
  GSTREAMER REQUIRED IMPORTED_TARGET gstreamer-1.0>=1.28 gstreamer-play-1.0>=1.28)

add_library(rngtk_video STATIC
  VideoPackage.cpp
  VideoPlayer.cpp
  VideoPlayerModule.cpp
  VideoPlayers.cpp
  VideoViewComponentView.cpp)
add_library(rngtk::video ALIAS rngtk_video)
target_include_directories(rngtk_video PUBLIC include)
target_link_libraries(rngtk_video
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkVideoSpec PkgConfig::GSTREAMER)
target_compile_definitions(rngtk_video
  PRIVATE
    ${RNGTK_LIBRARY_VERSION_DEFINITIONS}
    GST_DISABLE_DEPRECATED)
target_compile_options(rngtk_video PRIVATE -Wall -Werror)
