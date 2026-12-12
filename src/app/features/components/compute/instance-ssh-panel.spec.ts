import { TestBed } from '@angular/core/testing';
import { InstanceSshPanel } from './instance-ssh-panel';

function render(inputs: { browserTerminal: boolean; canGuide: boolean }) {
  TestBed.configureTestingModule({ imports: [InstanceSshPanel] });
  const fixture = TestBed.createComponent(InstanceSshPanel);
  fixture.componentRef.setInput('canConnect', true);
  fixture.componentRef.setInput('terminalVisible', false);
  fixture.componentRef.setInput('serverId', 's1');
  fixture.componentRef.setInput('serverIp', '203.0.113.5');
  fixture.componentRef.setInput('browserTerminal', inputs.browserTerminal);
  fixture.componentRef.setInput('canGuide', inputs.canGuide);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('the SSH panel of a server', () => {
  it('guides to the commands for your computer while the browser terminal is off', () => {
    const { fixture, el } = render({ browserTerminal: false, canGuide: true });
    let asked = false;
    fixture.componentInstance.waysIn.subscribe(() => (asked = true));
    expect(el.textContent).toContain('Shells open from your own computer');
    expect(el.textContent).not.toContain('Connect');
    (el.querySelector('[data-testid="instance-ways-in"]') as HTMLButtonElement).click();
    expect(asked).toBeTrue();
  });

  it('says why there is no guide for a server outside any cluster', () => {
    const { el } = render({ browserTerminal: false, canGuide: false });
    expect(
      (el.querySelector('[data-testid="instance-ways-in"]') as HTMLButtonElement).disabled,
    ).toBeTrue();
    expect(el.textContent).toContain('belongs to no cluster');
  });

  it('keeps the browser terminal where the operator turned it on', () => {
    const { el } = render({ browserTerminal: true, canGuide: true });
    expect(el.textContent).toContain('SSH terminal');
    expect(el.textContent).toContain('Connect');
  });
});
