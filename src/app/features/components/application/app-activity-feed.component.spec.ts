import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppAuditEventSummaryDto } from '../../../core/api/model/appAuditEventSummaryDto';
import { PermissionService } from '../../../core/services/permission.service';
import { AppRevisionsService } from '../../service/app-revisions.service';
import { ApplicationService } from '../../service/application.service';
import { AppActivityFeedComponent } from './app-activity-feed.component';

const release = { id: 'r9', eventType: 'deploy', revisionNumber: 9 } as AppAuditEventSummaryDto;

describe('going back from the history', () => {
  function mayGoBack(permission: boolean, access?: object): boolean {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppRevisionsService, useValue: {} },
        {
          provide: ApplicationService,
          useValue: { selectedApplication: signal({ currentRevisionId: 'r12', access }) },
        },
        {
          provide: PermissionService,
          useValue: { can: (key: string) => key === 'app:deploy' && permission },
        },
      ],
    });
    return TestBed.runInInjectionContext(() => new AppActivityFeedComponent()).canRollback(release);
  }

  it('is offered to somebody who may release the application', () => {
    expect(mayGoBack(true)).toBeTrue();
  });

  it('is not offered without that permission', () => {
    expect(mayGoBack(false)).toBeFalse();
  });

  it('is not offered on an application that is only shown', () => {
    expect(mayGoBack(true, { tabs: [], readOnly: true })).toBeFalse();
  });
});

describe('promoting from the history', () => {
  const feed = (app: object) => {
    const applications = signal([{ id: 'staging', name: 'Shop staging' }]);
    TestBed.configureTestingModule({
      providers: [
        { provide: AppRevisionsService, useValue: { rollingBack: signal(false) } },
        {
          provide: ApplicationService,
          useValue: { selectedApplication: signal(app), applications },
        },
        { provide: PermissionService, useValue: { can: () => true } },
      ],
    });
    return TestBed.runInInjectionContext(() => new AppActivityFeedComponent());
  };
  const built = { currentRevisionId: 'r9', category: 'user', sourceType: 'git_build' };
  const from = (applicationId: string) => ({
    ...release,
    changeMetadata: { promotedFrom: { applicationId, revisionNumber: 7 } },
  });

  it('is offered on the running revision too, and not on a temporary application', () => {
    expect(
      feed(built)
        ['actionsOf'](release)
        ?.map((a) => a.id),
    ).toEqual(['promote']);
    TestBed.resetTestingModule();
    expect(feed({ ...built, stackInstanceId: 'i1' })['actionsOf'](release)).toBeNull();
  });

  it('says where a version came from, by name only when it may be seen', () => {
    const history = feed(built);
    expect(history['promotedFrom'](from('staging'))).toBe(
      'Promoted from Shop staging, revision #7',
    );
    expect(history['promotedFrom'](from('hidden'))).toBe(
      'Promoted from another application, revision #7',
    );
    expect(history['promotedFrom'](release)).toBe('');
  });
});
