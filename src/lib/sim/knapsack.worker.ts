import { compareSearches, type CompareOptions } from './knapsack';

// The comparison takes seconds with the largest settings, so it runs off the main thread.
self.onmessage = ({ data }: MessageEvent<CompareOptions>) => self.postMessage(compareSearches(data));
