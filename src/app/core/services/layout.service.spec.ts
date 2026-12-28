import { TestBed } from '@angular/core/testing';
import { LayoutService } from './layout.service';

describe('LayoutService', () => {
  let changed: (e: { matches: boolean }) => void;
  const start = (matches: boolean) => {
    spyOn(globalThis, 'matchMedia').and.returnValue({
      matches,
      addEventListener: (_: string, f: typeof changed) => (changed = f),
      removeEventListener: () => undefined,
    } as never);
    return TestBed.inject(LayoutService);
  };
  beforeEach(() => localStorage.removeItem('flui:full-dashboard'));
  afterEach(() => localStorage.removeItem('flui:full-dashboard'));

  it('follows the width of the screen without being asked', () => {
    const layout = start(true);
    expect(layout.phone()).toBeTrue();
    changed({ matches: false });
    expect(layout.phone()).toBeFalse();
  });

  it('remembers on this device who asked for the full dashboard, and goes back', () => {
    const layout = start(true);
    layout.toggle();
    TestBed.tick();
    expect(layout.phone()).toBeFalse();
    expect(localStorage.getItem('flui:full-dashboard')).toBe('true');
    layout.toggle();
    expect(layout.phone()).toBeTrue();
  });
});
