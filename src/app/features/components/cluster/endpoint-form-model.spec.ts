import { emptyEndpointForm } from './endpoint-form-model';

describe('a new address', () => {
  it('starts with a certificate as soon as the cluster can issue one', () => {
    const form = emptyEndpointForm(null, false, false, true);
    expect(form.certificateRequired).toBeTrue();
    expect(form.hostnameMode).toBe('ip');
    expect(form.certChallenge).toBe('http-01');
  });

  it('starts without one when nothing can issue it yet', () => {
    expect(emptyEndpointForm(null, false, false, false).certificateRequired).toBeFalse();
  });
});
