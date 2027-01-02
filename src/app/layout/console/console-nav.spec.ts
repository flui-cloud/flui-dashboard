import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionService } from '../../core/services/permission.service';
import { SandboxService } from '../../core/services/sandbox.service';
import { SystemAppsPreference } from '../../core/services/system-apps-preference.service';
import { PlatformUpdateService } from '../../features/service/platform-update.service';
import { ProjectsService } from '../../features/service/projects.service';
import { ApplicationService } from '../../features/service/application.service';
import { ConsoleNav } from './console-nav';

describe('the menu', () => {
  const linksFor = (isAdmin: boolean, permissions: string[]) => {
    TestBed.configureTestingModule({
      providers: [
        ConsoleNav,
        provideRouter([]),
        {
          provide: PermissionService,
          useValue: {
            isAdmin: () => isAdmin,
            can: (permission: string) => permissions.includes(permission),
            hasSection: () => true,
            isSectionReadOnly: () => false,
          },
        },
        { provide: SandboxService, useValue: { guest: signal(false), allows: () => true } },
        { provide: SystemAppsPreference, useValue: { shown: signal(false) } },
        {
          provide: ApplicationService,
          useValue: { workloadListCounts: signal({ applications: 0, data: 0, system: 0 }) },
        },
        { provide: ProjectsService, useValue: { projects: signal([]) } },
        { provide: PlatformUpdateService, useValue: { updateAvailable: signal(false) } },
      ],
    });
    const links = TestBed.inject(ConsoleNav)
      .sections()
      .flatMap((section) => section.items.map((item) => item.link));
    TestBed.resetTestingModule();
    return links;
  };

  it('leads to the models of applications only who decides them', () => {
    expect(linksFor(false, ['app:read'])).not.toContain('/apps/models');
    expect(linksFor(false, ['app:read'])).toContain('/apps/applications');
    expect(linksFor(false, ['integration:manage'])).toContain('/apps/models');
    expect(linksFor(true, [])).toContain('/apps/models');
  });
});
