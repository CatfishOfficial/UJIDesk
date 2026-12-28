import { describe, expect, it } from 'vitest';
import { detectQuality, resolveQuality, slowSample, stepDown } from './quality';

describe('detectQuality', () => {
  it('goes Lite for software rendering, no WebGL, or a tiny machine', () => {
    expect(detectQuality({ renderer: 'Google SwiftShader', cores: 8, memory: 8 })).toBe('lite');
    expect(detectQuality({ renderer: 'llvmpipe (LLVM 15.0.7, 256 bits)' })).toBe('lite');
    expect(detectQuality({ webgl: false })).toBe('lite');
    expect(detectQuality({ renderer: 'Mali-G52', cores: 8, memory: 4 })).toBe('lite');
    expect(detectQuality({ renderer: 'Intel(R) UHD Graphics 600', cores: 2, memory: 4 })).toBe('lite');
    expect(detectQuality({ renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620)', cores: 2, memory: 4 })).toBe('lite');
  });
  it('goes Max only for a strong GPU on a roomy machine', () => {
    expect(detectQuality({ renderer: 'Apple M2', cores: 8, memory: 8 })).toBe('max');
    expect(detectQuality({ renderer: 'ANGLE (NVIDIA GeForce RTX 3060)', cores: 12, memory: 8 })).toBe('max');
    expect(detectQuality({ renderer: 'ANGLE (NVIDIA GeForce RTX 3060)', cores: 4, memory: 8 })).toBe('standard');
  });
  it('is Standard for everything in between, or when the browser says nothing', () => {
    expect(detectQuality({ renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620)', cores: 8, memory: 8 })).toBe('standard');
    expect(detectQuality({})).toBe('standard');
  });
});

describe('resolveQuality', () => {
  it('uses the pick when one is made, ignoring the watcher', () => {
    expect(resolveQuality('max', 'lite', 'lite')).toBe('max');
  });
  it('uses the guess on Auto, capped by the watcher', () => {
    expect(resolveQuality('auto', 'max', null)).toBe('max');
    expect(resolveQuality('auto', 'max', 'standard')).toBe('standard');
    expect(resolveQuality('auto', 'standard', 'max')).toBe('standard');
  });
  it('steps down one level at a time and stops at Lite', () => {
    expect(stepDown('max')).toBe('standard');
    expect(stepDown('standard')).toBe('lite');
    expect(stepDown('lite')).toBe('lite');
  });
});

describe('slowSample', () => {
  const frames = (ms: number, n = 60) => Array.from({ length: n }, () => ms);
  it('passes 60fps and 120fps, fails a steady 30fps', () => {
    expect(slowSample(frames(16.7))).toBe(false);
    expect(slowSample(frames(8.3, 240))).toBe(false);
    expect(slowSample(frames(33))).toBe(true);
  });
  it('shrugs off a few hitches and tab switches', () => {
    expect(slowSample([...frames(16.7, 57), 40, 45, 3000])).toBe(false);
  });
  it('needs enough frames to judge', () => {
    expect(slowSample(frames(40, 10))).toBe(false);
  });
});
