import { afterEach, describe, expect, it, vi } from 'vitest';
import { armGestureOnce } from '../../permissions/gesture';

describe('armGestureOnce', () => {
  const disposers: Array<() => void> = [];

  const arm = (cb: () => void): (() => void) => {
    const dispose = armGestureOnce(cb);
    disposers.push(dispose);
    return dispose;
  };

  afterEach(() => {
    while (disposers.length) disposers.pop()?.();
    document.body.innerHTML = '';
  });

  it('should fire on a click', () => {
    const cb = vi.fn();
    arm(cb);
    document.dispatchEvent(new Event('click'));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it.each(['click', 'touchstart', 'touchend', 'keydown'])('should fire on %s', (type) => {
    const cb = vi.fn();
    arm(cb);
    document.dispatchEvent(new Event(type));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('should fire at most once per arming', () => {
    const cb = vi.fn();
    arm(cb);
    document.dispatchEvent(new Event('click'));
    document.dispatchEvent(new Event('click'));
    document.dispatchEvent(new Event('keydown'));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('should remove every listener once one fires, not just the one that fired', () => {
    const cb = vi.fn();
    arm(cb);
    document.dispatchEvent(new Event('keydown'));
    document.dispatchEvent(new Event('click'));
    document.dispatchEvent(new Event('touchstart'));
    document.dispatchEvent(new Event('touchend'));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('should be re-armable after firing', () => {
    const first = vi.fn();
    arm(first);
    document.dispatchEvent(new Event('click'));

    const second = vi.fn();
    arm(second);
    document.dispatchEvent(new Event('click'));

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('should support several concurrent armings', () => {
    const a = vi.fn();
    const b = vi.fn();
    arm(a);
    arm(b);
    document.dispatchEvent(new Event('click'));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('should not fire after being disposed', () => {
    const cb = vi.fn();
    const dispose = arm(cb);
    dispose();
    document.dispatchEvent(new Event('click'));
    expect(cb).not.toHaveBeenCalled();
  });

  it('should tolerate disposing twice', () => {
    const dispose = arm(vi.fn());
    dispose();
    expect(() => dispose()).not.toThrow();
  });

  it('should tolerate disposing after the callback fired', () => {
    const dispose = arm(vi.fn());
    document.dispatchEvent(new Event('click'));
    expect(() => dispose()).not.toThrow();
  });

  it('should listen in capture phase so stopPropagation cannot hide the gesture', () => {
    const cb = vi.fn();
    arm(cb);

    const target = document.createElement('button');
    document.body.appendChild(target);
    target.addEventListener('click', (e) => e.stopPropagation());

    target.dispatchEvent(new Event('click', { bubbles: true }));
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
