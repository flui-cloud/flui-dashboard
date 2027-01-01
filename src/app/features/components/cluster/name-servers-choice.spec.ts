import { TestBed } from '@angular/core/testing';
import { NameServersChoice } from '../../model/name-servers.models';
import { NameServersChoiceField } from './name-servers-choice';

describe('NameServersChoiceField', () => {
  let told: (NameServersChoice | null)[];

  function render(inputs: Record<string, unknown> = {}) {
    told = [];
    const fixture = TestBed.createComponent(NameServersChoiceField);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.componentInstance.chosen.subscribe((one) => told.push(one));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const at = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    return {
      el,
      at,
      press: (id: string) => {
        at(id)!.click();
        fixture.detectChanges();
      },
      write: (index: number, text: string) => {
        const field = el.querySelectorAll<HTMLInputElement>('input[type="text"]')[index];
        field.value = text;
        field.dispatchEvent(new Event('input'));
        fixture.detectChanges();
      },
    };
  }

  it('says what is chosen and opens only when asked', () => {
    const page = render({ folded: true });
    expect(page.el.textContent).toContain('Quad9 and Cloudflare');
    expect(page.el.querySelector('input')).toBeNull();
    page.press('name-servers-open');
    expect(page.el.querySelectorAll('input[type="radio"]').length).toBe(4);
    expect(told).toEqual([]);
  });

  it('tells a ready choice without a warning', () => {
    const page = render();
    page.press('name-servers-cloudflare-google');
    expect(told.at(-1)).toEqual({ source: 'addresses', servers: ['1.1.1.1', '8.8.8.8'] });
    expect(page.at('name-servers-slow')).toBeNull();
  });

  it("warns about certificates with the provider's own", () => {
    const page = render();
    page.press('name-servers-provider');
    expect(told.at(-1)).toEqual({ source: 'provider' });
    expect(page.at('name-servers-slow')).not.toBeNull();
  });

  it('does not offer them where applications cannot reach them', () => {
    expect(render({ provider: 'google' }).at('name-servers-provider')).toBeNull();
  });

  it('takes up to three addresses, each one checked as it is written', () => {
    const page = render({ start: { source: 'addresses', servers: ['10.0.0.2'] } });
    page.press('name-servers-add');
    page.write(1, '10.0.0.2');
    expect(told.at(-1)).toBeNull();
    expect(page.el.textContent).toContain('It is already in the list.');
    page.write(1, '127.0.0.53');
    expect(page.el.textContent).toContain('Applications cannot reach this address.');
    page.write(1, '10.43.0.10');
    expect(page.el.textContent).toContain('This is inside the cluster itself.');
    page.write(1, '10.0.0.3');
    expect(told.at(-1)).toEqual({ source: 'addresses', servers: ['10.0.0.2', '10.0.0.3'] });
    page.press('name-servers-add');
    expect(page.at('name-servers-add')).toBeNull();
  });

  it('never leaves the list without one', () => {
    const page = render({ start: { source: 'addresses', servers: ['10.0.0.2', '10.0.0.3'] } });
    const remove = () => page.el.querySelectorAll<HTMLElement>('button[aria-label^="Remove"]');
    remove()[0].click();
    expect(told.at(-1)).toEqual({ source: 'addresses', servers: ['10.0.0.3'] });
    page.write(0, '');
    expect(told.at(-1)).toBeNull();
    expect(remove().length).toBe(0);
  });
});
