# Makes what apps can build against without compiling the host: everything in
# one shared library, librngtk, and what packages need to compile against it,
# written to rngtk-prebuilt.txt. packages/gtk/scripts/package-prebuilt.mts
# makes a package of them. PrebuiltHost.cmake is what uses it.

file(GENERATE
  OUTPUT "${CMAKE_BINARY_DIR}/rngtk-empty.cpp"
  CONTENT "// librngtk is made of the libraries it links.\n")
add_library(rngtk SHARED "${CMAKE_BINARY_DIR}/rngtk-empty.cpp")

# Static libraries keep only the objects something uses, and apps' code isn't
# known here. Object libraries are in librngtk_host already.
set(rngtk_whole_archives "$<LINK_LIBRARY:WHOLE_ARCHIVE,rngtk_host>")
foreach(library IN LISTS RNGTK_REACT_NATIVE_LIBRARIES)
  if(TARGET ${library})
    get_target_property(type ${library} TYPE)
    if(type STREQUAL "STATIC_LIBRARY")
      list(APPEND rngtk_whole_archives "$<LINK_LIBRARY:WHOLE_ARCHIVE,${library}>")
    endif()
  endif()
endforeach()
target_link_libraries(rngtk PRIVATE ${rngtk_whole_archives})
# Each library in the archives repeats what others have once. Nothing may be
# left for apps' links to find missing.
target_link_options(rngtk PRIVATE -Wl,--allow-multiple-definition -Wl,--no-undefined)
# It's packaged and used elsewhere, with the libraries it links next to it.
set_target_properties(rngtk PROPERTIES
  BUILD_WITH_INSTALL_RPATH ON
  INSTALL_RPATH "$ORIGIN")

# One line for each value, as flags hold quotes.
function(rngtk_usage_lines property key output)
  set(${output}
    "$<LIST:TRANSFORM,$<REMOVE_DUPLICATES:$<TARGET_PROPERTY:rngtk_host,${property}>>,PREPEND,${key} >"
    PARENT_SCOPE)
endfunction()
rngtk_usage_lines(INTERFACE_INCLUDE_DIRECTORIES include includes)
rngtk_usage_lines(INTERFACE_COMPILE_DEFINITIONS definition definitions)
rngtk_usage_lines(INTERFACE_COMPILE_OPTIONS option options)
file(GENERATE
  OUTPUT "${CMAKE_BINARY_DIR}/rngtk-prebuilt.txt"
  CONTENT "config $<CONFIG>
reactNative ${REACT_NATIVE_DIR}
hostSource ${CMAKE_CURRENT_SOURCE_DIR}
binaryDir ${CMAKE_BINARY_DIR}
library $<TARGET_FILE:rngtk>
jsi $<TARGET_FILE:jsi>
hermes $<TARGET_PROPERTY:hermes-engine::hermesvm,IMPORTED_LOCATION>
hermesc $<TARGET_PROPERTY:hermes-engine::hermesc,IMPORTED_LOCATION>
$<JOIN:${includes},\n>
$<JOIN:${definitions},\n>
$<JOIN:${options},\n>
")
