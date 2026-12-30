import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DeployReviewMarketplace } from './deploy-review-marketplace';
import { DeployStepGenerate } from './deploy-step-generate';

describe('allowing the server that runs Flui', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('says where a server is added, and no command that does not exist', () => {
    const fixture = TestBed.createComponent(DeployReviewMarketplace);
    const answers: boolean[] = [];
    fixture.componentInstance.masterAllowedChange.subscribe((allowed) => answers.push(allowed));
    fixture.componentRef.setInput('detail', { name: 'Vault' });
    fixture.componentRef.setInput('clusterId', 'c1');
    fixture.componentRef.setInput('masterRelevant', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Vault keeps its data on one server.');
    expect(el.textContent).not.toContain('flui node add');
    expect(el.querySelector('a[href="/cluster/c1/nodes"]')?.textContent).toContain('add a server');
    el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    expect(answers).toEqual([true]);
  });

  it('offers to allow it in place of the same try again', () => {
    const fixture = TestBed.createComponent(DeployStepGenerate);
    let allowed = 0;
    fixture.componentInstance.allowControlServer.subscribe(() => allowed++);
    fixture.componentRef.setInput('orchestrationPhase', 'error');
    fixture.componentRef.setInput('orchestrationError', 'No.');
    fixture.detectChanges();
    const buttons = () =>
      [...fixture.nativeElement.querySelectorAll('button')].map((b) => b.textContent.trim());
    expect(buttons()).toEqual(['Retry']);
    fixture.componentRef.setInput('needsControlServer', true);
    fixture.detectChanges();
    expect(buttons()).toEqual(['Allow and try again']);
    fixture.nativeElement.querySelector('button').click();
    expect(allowed).toBe(1);
  });
});
