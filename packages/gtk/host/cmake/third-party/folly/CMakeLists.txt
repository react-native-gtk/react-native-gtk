# Builds the part of folly React Native uses, as folly_runtime, from the
# release Dependencies.cmake downloads. Its own CMake project builds all of
# folly and needs many more libraries.

cmake_minimum_required(VERSION 3.25)
project(folly LANGUAGES CXX)

# Public, so React Native's code sees folly configured as it was built.
set(folly_flags
  # No generated folly-config.h: these flags configure it instead.
  -DFOLLY_NO_CONFIG=1
  -DFOLLY_HAVE_CLOCK_GETTIME=1
  -DFOLLY_HAVE_PTHREAD=1
  -DFOLLY_MOBILE=0
  -DFOLLY_CFG_NO_COROUTINES=1)

add_library(folly_runtime STATIC
  folly/Conv.cpp
  folly/detail/StaticSingletonManager.cpp
  folly/memory/ReentrantAllocator.cpp
  folly/Demangle.cpp
  folly/FileUtil.cpp
  folly/Format.cpp
  folly/ScopeGuard.cpp
  folly/SharedMutex.cpp
  folly/String.cpp
  folly/Unicode.cpp
  folly/concurrency/CacheLocality.cpp
  folly/container/detail/F14Table.cpp
  folly/detail/FileUtilDetail.cpp
  folly/detail/Futex.cpp
  folly/detail/SplitStringSimd.cpp
  folly/detail/UniqueInstance.cpp
  folly/hash/SpookyHashV2.cpp
  folly/io/IOBuf.cpp
  folly/json/dynamic.cpp
  folly/json/json.cpp
  folly/json/json_pointer.cpp
  folly/lang/CString.cpp
  folly/lang/Exception.cpp
  folly/lang/SafeAssert.cpp
  folly/lang/ToAscii.cpp
  folly/memory/SanitizeAddress.cpp
  folly/memory/detail/MallocImpl.cpp
  folly/net/NetOps.cpp
  folly/portability/SysUio.cpp
  folly/synchronization/ParkingLot.cpp
  folly/synchronization/SanitizeThread.cpp
  folly/system/AtFork.cpp
  folly/system/ThreadId.cpp
  folly/system/ThreadName.cpp)
target_compile_options(folly_runtime PUBLIC ${folly_flags})
# folly picks up React Native's -Werror through fast_float, and uses
# std::unexpected_handler, which libstdc++ 16 deprecates.
target_compile_options(folly_runtime
  PRIVATE -Wno-sign-compare -Wno-error=deprecated-declarations)
target_include_directories(folly_runtime PUBLIC .)
target_link_libraries(folly_runtime
  PUBLIC boost double-conversion fast_float fmt glog)
