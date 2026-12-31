import { TestBed } from '@angular/core/testing';
import { ClusterCreateStepEndpoint } from './cluster-create-step-endpoint';

describe('ClusterCreateStepEndpoint, the promise on test addresses', () => {
  const said = (ownAddresses: boolean): string => {
    const fixture = TestBed.createComponent(ClusterCreateStepEndpoint);
    fixture.componentRef.setInput('ownAddresses', ownAddresses);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  };

  it("offers a free certificate where the provider's servers are on the internet", () => {
    expect(said(false)).toContain("with a free Let's Encrypt certificate");
  });

  it('warns instead where the servers sit in a network of their own', () => {
    expect(said(true)).not.toContain("free Let's Encrypt");
    expect(said(true)).toContain('browsers show a certificate warning');
  });
});
