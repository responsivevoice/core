import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LISTEN_LABEL,
  DEFAULT_LISTEN_TOOLTIP,
  renderListenPrompt,
  resolveListenLabel,
} from '../../permissions/listen-prompt-renderer';

describe('renderListenPrompt', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  describe('element', () => {
    it('should render a real button so it is keyboard operable', () => {
      const el = renderListenPrompt({}, vi.fn());
      expect(el.tagName).toBe('BUTTON');
      expect(el.type).toBe('button');
    });

    it('should carry the marker attribute', () => {
      const el = renderListenPrompt({}, vi.fn());
      expect(el.hasAttribute('data-rv-listen-prompt')).toBe(true);
    });

    it('should mark the glyph aria-hidden so the button name is not doubled', () => {
      const el = renderListenPrompt({}, vi.fn());
      const svg = el.querySelector('.rvListenPromptIcon svg');
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('aria-hidden')).toBe('true');
    });
  });

  describe('label', () => {
    it('should use the default label when none is given', () => {
      const el = renderListenPrompt({}, vi.fn());
      expect(el.querySelector('.rvListenPromptText')?.textContent).toBe(DEFAULT_LISTEN_LABEL);
    });

    it('should use the supplied label', () => {
      const el = renderListenPrompt({ label: 'Escuchar' }, vi.fn());
      expect(el.querySelector('.rvListenPromptText')?.textContent).toBe('Escuchar');
    });

    it('should set tooltip and aria-label from the same source', () => {
      const el = renderListenPrompt({}, vi.fn());
      expect(el.title).toBe(DEFAULT_LISTEN_TOOLTIP);
      expect(el.getAttribute('aria-label')).toBe(DEFAULT_LISTEN_TOOLTIP);
    });

    it('should not interpret markup in the label', () => {
      const el = renderListenPrompt({ label: '<img src=x onerror=alert(1)>' }, vi.fn());
      const text = el.querySelector('.rvListenPromptText');
      expect(text?.querySelector('img')).toBeNull();
      expect(text?.textContent).toBe('<img src=x onerror=alert(1)>');
    });
  });

  describe('resolveListenLabel', () => {
    it('should fall back to the default when nothing is set', () => {
      expect(resolveListenLabel({})).toBe(DEFAULT_LISTEN_LABEL);
    });

    it('should use label when set', () => {
      expect(resolveListenLabel({ label: 'Escuchar' })).toBe('Escuchar');
    });

    it('should fall back to the deprecated allowLabel', () => {
      expect(resolveListenLabel({ allowLabel: 'PLAY' })).toBe('PLAY');
    });

    it('should prefer label over allowLabel', () => {
      expect(resolveListenLabel({ label: 'Escuchar', allowLabel: 'PLAY' })).toBe('Escuchar');
    });

    it('should treat an empty label as an intentional blank, not a fallback', () => {
      expect(resolveListenLabel({ label: '', allowLabel: 'PLAY' })).toBe('');
    });
  });

  describe('classPrefix', () => {
    it('should apply a custom prefix to every class', () => {
      const el = renderListenPrompt({ prefix: 'myapp' }, vi.fn());
      expect(el.className).toBe('myappListenPrompt');
      expect(el.querySelector('.myappListenPromptText')).not.toBeNull();
      expect(el.querySelector('.myappListenPromptIcon')).not.toBeNull();
    });
  });

  describe('position', () => {
    it('should anchor bottom by default', () => {
      const el = renderListenPrompt({}, vi.fn());
      expect(el.getAttribute('data-rv-listen-edge')).toBe('bottom');
    });

    it('should anchor top when requested', () => {
      const el = renderListenPrompt({ position: 'top' }, vi.fn());
      expect(el.getAttribute('data-rv-listen-edge')).toBe('top');
    });

    it('should not prefix the data attribute, which is not a CSS class', () => {
      const el = renderListenPrompt({ prefix: 'myapp', position: 'top' }, vi.fn());
      expect(el.getAttribute('data-rv-listen-edge')).toBe('top');
      expect(el.hasAttribute('data-myapp-listen-edge')).toBe(false);
    });
  });

  describe('offsets', () => {
    it('should not set custom properties when no offsets are given', () => {
      const el = renderListenPrompt({}, vi.fn());
      expect(el.style.getPropertyValue('--rv-listen-offset')).toBe('');
    });

    it('should set offsets as custom properties on the element', () => {
      const el = renderListenPrompt({ offset: 20, mobileOffset: 14 }, vi.fn());
      expect(el.style.getPropertyValue('--rv-listen-offset')).toBe('20px');
      expect(el.style.getPropertyValue('--rv-listen-offset-mobile')).toBe('14px');
    });

    it('should treat zero as a real offset', () => {
      const el = renderListenPrompt({ offset: 0 }, vi.fn());
      expect(el.style.getPropertyValue('--rv-listen-offset')).toBe('0px');
    });
  });

  describe('activation', () => {
    it('should invoke the callback on click', () => {
      const onActivate = vi.fn();
      const el = renderListenPrompt({}, onActivate);
      document.body.appendChild(el);
      el.click();
      expect(onActivate).toHaveBeenCalledTimes(1);
    });

    it('should invoke the callback when the inner text is clicked', () => {
      const onActivate = vi.fn();
      const el = renderListenPrompt({}, onActivate);
      document.body.appendChild(el);
      el.querySelector<HTMLElement>('.rvListenPromptText')?.click();
      expect(onActivate).toHaveBeenCalledTimes(1);
    });
  });
});
