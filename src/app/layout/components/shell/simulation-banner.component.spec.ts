import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { SimulationBannerComponent } from './simulation-banner.component';
import { SimulationService, SimulationState } from '../../../core/services/simulation.service';

describe('SimulationBannerComponent', () => {
  const build = (active: boolean, state: SimulationState | null = null) => {
    const simulation = {
      active,
      state: signal(state),
      read: jasmine.createSpy('read').and.returnValue(of(state)),
      run: jasmine.createSpy('run').and.returnValue(of(undefined)),
      open: jasmine.createSpy('open').and.returnValue(of(undefined)),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: SimulationService, useValue: simulation }],
    });
    const fixture = TestBed.createComponent(SimulationBannerComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const click = (id: string) =>
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!.click();
    return { fixture, simulation, el, click };
  };

  it('is not there on a real installation, and asks it nothing', () => {
    const { el, simulation } = build(false);
    expect(el.textContent?.trim()).toBe('');
    expect(simulation.read).not.toHaveBeenCalled();
  });

  it('says that nothing is real', () => {
    const { el, fixture } = build(true, { load: false, servers: ['a'], waiting: [] });
    expect(el.textContent).toContain('Simulated');
    expect(el.textContent).toContain('No server, network or price here is real.');
    fixture.destroy();
  });

  it('counts the copies that wait, and offers the way back', () => {
    const { el, click, simulation, fixture } = build(true, {
      load: true,
      servers: ['a'],
      waiting: ['API', 'API'],
    });
    expect(el.textContent).toContain('2 copies wait for a server with room');
    click('simulation-load');
    expect(simulation.run).toHaveBeenCalledWith('load/off');
    fixture.destroy();
  });

  it('starts again with a new session', () => {
    const { click, simulation, fixture } = build(true, { load: true, servers: [], waiting: [] });
    const reload = spyOn(fixture.componentInstance as never, 'reload' as never);
    click('simulation-reset');
    expect(simulation.run).toHaveBeenCalledWith('reset');
    expect(simulation.open).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    fixture.destroy();
  });
});
