import { TestBed } from '@angular/core/testing';
import { IntroClock, STEP_MS } from './intro-clock';

describe('the steps of an introduction', () => {
  let calm = false;
  const build = () => {
    spyOn(globalThis, 'matchMedia').and.returnValue({
      matches: calm,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as MediaQueryList);
    TestBed.configureTestingModule({ providers: [IntroClock] });
    const clock = TestBed.inject(IntroClock);
    TestBed.tick();
    return clock;
  };
  const wait = (ms: number) => {
    jasmine.clock().tick(ms);
    TestBed.tick();
  };

  beforeEach(() => {
    calm = false;
    jasmine.clock().install();
  });
  afterEach(() => jasmine.clock().uninstall());

  it('turn by themselves, and begin again after the last', () => {
    const clock = build();
    const seen = [0, 1, 2, 3].map(() => {
      const at = clock.step();
      wait(STEP_MS);
      return at;
    });
    expect(seen).toEqual([0, 1, 2, 0]);
  });

  it('stay where somebody put them, with the picture still playing', () => {
    const clock = build();
    clock.choose(2);
    wait(STEP_MS * 2);
    expect(clock.step()).toBe(2);
    expect(clock.paused()).toBeFalse();
  });

  it('stop and start again on request', () => {
    const clock = build();
    clock.toggle();
    TestBed.tick();
    wait(STEP_MS * 2);
    expect([clock.step(), clock.paused()]).toEqual([0, true]);
    clock.toggle();
    TestBed.tick();
    wait(STEP_MS);
    expect(clock.step()).toBe(1);
  });

  it('do not turn where the device asks for less motion, unless Play is pressed', () => {
    calm = true;
    const clock = build();
    wait(STEP_MS * 2);
    expect([clock.step(), clock.paused()]).toEqual([0, true]);
    clock.toggle();
    TestBed.tick();
    wait(STEP_MS);
    expect(clock.step()).toBe(1);
  });
});
