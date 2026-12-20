# The clipboard package, which apps link: rngtk::clipboard, built with the
# host it links, rngtk::host, which has GTK, and its codegen library,
# react_codegen_RNGtkClipboardSpec, which generate-gtk generates.

add_library(rngtk_clipboard STATIC
  ClipboardModule.cpp
  ClipboardPackage.cpp)
add_library(rngtk::clipboard ALIAS rngtk_clipboard)
target_include_directories(rngtk_clipboard PUBLIC include)
target_link_libraries(rngtk_clipboard
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkClipboardSpec)
target_compile_definitions(rngtk_clipboard
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_clipboard PRIVATE -Wall -Werror)
