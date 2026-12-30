import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppConfigService } from '../../../core/services/app-config.service';
import { BackupService } from '../../service/backup.service';
import { AppBackupProtectionComponent, Protection } from './app-backup-protection.component';

describe('AppBackupProtectionComponent', () => {
  const show = async (over: Partial<Protection>): Promise<HTMLElement> => {
    await TestBed.configureTestingModule({
      imports: [AppBackupProtectionComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        { provide: BackupService, useValue: { destinations: () => [] } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(AppBackupProtectionComponent);
    fixture.componentRef.setInput('appId', 'a-1');
    fixture.componentRef.setInput('database', true);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/applications/a-1/backup-protection')
      .flush({ protectedOffCluster: false, policies: [], ...over });
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement;
  };
  const warning = { message: 'Dumps of it cannot be restored yet.', detail: 'Copy its volume.' };

  it('says in a line what its backup cannot do, and the rest to who asks', async () => {
    const said = (await show({ warning })).querySelector('[data-testid="backup-warning"]');
    expect(said?.querySelector('.fl-alert__title')?.textContent).toContain(warning.message);
    const details = said?.querySelector('details');
    expect(details?.open).toBeFalse();
    expect(details?.textContent).toContain(warning.detail);
  });

  it('says nothing when there is nothing to say', async () => {
    const page = await show({ warning: null });
    expect(page.querySelector('[data-testid="backup-warning"]')).toBeNull();
  });
});
