import { describe, expect, it } from 'vitest'
import { MASCOT_POSES, mascotAsset } from '../src/mascot'

describe('maskot pozu', () => {
  it('çizimi olan poz kendisi, olmayan "hold" (K-U2)', () => {
    expect(MASCOT_POSES.map(mascotAsset)).toEqual(['wave', 'hold', 'cheer', 'hold', 'hold', 'hold'])
  })
})
