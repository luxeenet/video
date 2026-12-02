import { describe, it, expect } from 'vitest';
import { selectTargetRenditions } from './index.js';

describe('@ppv/video-processing', () => {
  it('selects adaptive renditions up to source height', () => {
    expect(selectTargetRenditions(1080).map((r) => r.name)).toEqual(['360p', '480p', '720p', '1080p']);
    expect(selectTargetRenditions(720).map((r) => r.name)).toEqual(['360p', '480p', '720p']);
    expect(selectTargetRenditions(480).map((r) => r.name)).toEqual(['360p', '480p']);
    expect(selectTargetRenditions(240).map((r) => r.name)).toEqual(['360p']);
  });
});

