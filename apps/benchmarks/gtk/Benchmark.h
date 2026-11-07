#pragma once

// What the benchmarks' apps do for run.mts beyond running their JavaScript:
// between SIGUSR1 and SIGUSR2, they record what GDK knows of each frame they
// paint, which goes to BENCHMARK_FRAMES, and, with BENCHMARK_RESIZE, resize
// their window on each frame, as a person dragging its edge does.
void handleBenchmarkSignals();
