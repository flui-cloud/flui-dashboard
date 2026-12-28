import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AppConfigService } from '../../core/services/app-config.service';
import { LogsScreen } from './logs.screen';

describe('LogsScreen', () => {
  let fixture: ComponentFixture<LogsScreen>;
  let http: HttpTestingController;
  let path: BehaviorSubject<ParamMap>;

  const el = () => fixture.nativeElement as HTMLElement;
  const texts = () =>
    [...el().querySelectorAll('[data-testid=line] .fa-log__text')].map((l) => l.textContent);
  const asked = () => http.match((r) => r.url.endsWith('/logs'));
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const line = (second: number, message: string, level = 'info') => ({
    timestamp: `2026-12-28T06:00:0${second}.000Z`,
    message,
    level,
  });

  beforeEach(() => {
    const route = {
      paramMap: (path = new BehaviorSubject(convertToParamMap({ id: 'a1' }))),
      queryParamMap: of(convertToParamMap({})),
    };
    TestBed.configureTestingModule({
      imports: [LogsScreen],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { apiBaseUrl: 'http://api' } },
        { provide: ActivatedRoute, useValue: route },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LogsScreen);
    fixture.detectChanges();
  });

  it('shows the newest line first, also one without a level', async () => {
    asked()[0].flush({ logs: [line(1, 'old'), line(3, 'new', ''), line(2, 'middle')] });
    await settle();
    expect(texts()).toEqual(['new', 'middle', 'old']);
  });

  it('asks for the problems once, and an answer that comes late changes nothing', async () => {
    const [first] = asked();
    el().querySelector<HTMLElement>('[data-testid=problems]')!.click();
    const next = asked();
    expect(next.length).toBe(1);
    expect(next[0].request.params.get('level')).toBe('error|warn');
    next[0].flush({ logs: [line(1, 'broken', 'error')] });
    first.flush({ logs: [line(2, 'fine')] });
    await settle();
    expect(texts()).toEqual(['broken']);
  });

  it('says it when Flui did not answer, instead of that nothing was written', async () => {
    asked()[0].flush('no', { status: 500, statusText: 'no' });
    await settle();
    expect(el().textContent).toContain('Flui did not answer');
    expect(el().textContent).not.toContain('Nothing written');
  });

  it('looks further back when asked', async () => {
    asked()[0].flush({ logs: [] });
    await settle();
    el().querySelector<HTMLElement>('[data-testid=further]')!.click();
    const { params } = asked()[0].request;
    const hours = (Date.parse(params.get('end')!) - Date.parse(params.get('start')!)) / 3_600_000;
    expect(Math.round(hours)).toBe(24);
  });

  it('follows the address to another application', async () => {
    asked()[0].flush({ logs: [line(1, 'of the first')] });
    await settle();
    path.next(convertToParamMap({ id: 'a2' }));
    fixture.detectChanges();
    const [next] = asked();
    expect(next.request.url).toContain('a2');
    expect(texts()).toEqual([]);
    next.flush({ logs: [line(2, 'of the second')] });
    await settle();
    expect(texts()).toEqual(['of the second']);
  });
});
