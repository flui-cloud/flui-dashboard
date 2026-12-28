import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../../core/services/app-config.service';
import { BackupOperationsTracker } from './backup-operations.tracker';
import { BackupService } from './backup.service';

describe('restoring a database backup', () => {
  const refused = async (code: string) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiBaseUrl: '' } },
        { provide: BackupOperationsTracker, useValue: {} },
      ],
    });
    const service = TestBed.inject(BackupService);
    const answer = service.restoreDatabase('b1', { name: 'orders' });
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.method === 'POST')
      .flush({ code, message: 'What it says.' }, { status: 409, statusText: 'Conflict' });
    return { answer: await answer, error: service.error() };
  };

  it('tells that a temporary instance wrote it, for somebody to agree to', async () => {
    expect(await refused('BACKUP_FROM_TEMPORARY_INSTANCE')).toEqual({
      answer: 'from-temporary-instance',
      error: null,
    });
  });

  it('keeps any other refusal for an error', async () => {
    expect(await refused('OTHER')).toEqual({ answer: null, error: 'What it says.' });
  });
});
