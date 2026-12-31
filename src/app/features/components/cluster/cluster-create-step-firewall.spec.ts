import { FormArray, FormBuilder, FormControl, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ProvidersService } from '../../service/providers.service';
import { defaultRuleGroup } from './cluster-create-firewall-form';
import { ClusterCreateStepFirewall } from './cluster-create-step-firewall';

describe('ClusterCreateStepFirewall', () => {
  function render(sshAlwaysOpen: boolean): string {
    TestBed.configureTestingModule({
      providers: [{ provide: ProvidersService, useValue: { nameOf: (id: string) => id } }],
    });
    const rule = defaultRuleGroup(
      new FormBuilder(),
      { description: 'SSH Access', direction: 'in', protocol: 'tcp', port: '22' } as never,
      '203.0.113.7',
    );
    const fixture = TestBed.createComponent(ClusterCreateStepFirewall);
    fixture.componentRef.setInput(
      'form',
      new FormGroup({ enabled: new FormControl(true), rules: new FormArray([rule]) }),
    );
    fixture.componentRef.setInput('userIp', '203.0.113.7');
    fixture.componentRef.setInput('sshAlwaysOpen', sshAlwaysOpen);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    return `${page.textContent} ${page.querySelectorAll('textarea').length} fields`;
  }

  it('asks who may reach SSH where the provider can narrow it', () => {
    const page = render(false);
    expect(page).toContain('SSH on port 22 is open to your public IP');
    expect(page).toContain('1 fields');
  });

  it('asks for no addresses where SSH stays open whatever they say', () => {
    const page = render(true);
    expect(page).toContain('SSH on port 22 stays open to every address');
    expect(page).not.toContain('is open to your public IP');
    expect(page).toContain('0 fields');
  });
});
