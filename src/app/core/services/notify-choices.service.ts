import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AccountService } from '../api/api/account.service';
import { NotificationAboutDto } from '../api/model/notificationAboutDto';
import { NotificationChoiceDto } from '../api/model/notificationChoiceDto';
import { AuthService } from './auth.service';
import { SandboxService } from './sandbox.service';

export type NotifyAbout = NotificationAboutDto.AboutEnum;
/** `usual`: nothing chosen, so the project decides, and then each device. */
export type NotifyLevel = NotificationChoiceDto.LevelEnum | 'usual';

/** What the signed-in person wants to be told about single applications and projects. */
@Injectable({ providedIn: 'root' })
export class NotifyChoicesService {
  private readonly api = inject(AccountService);
  private readonly auth = inject(AuthService);
  private readonly sandbox = inject(SandboxService);

  private readonly _chosen = signal<NotificationChoiceDto[]>([]);
  readonly chosen = this._chosen.asReadonly();
  readonly available = computed(
    () =>
      !!this.auth.currentUser()?.userId &&
      !this.sandbox.visitor() &&
      !this.auth.holdsToken() &&
      this.sandbox.allows('GET', '/account/notifications/choices'),
  );

  async load(): Promise<void> {
    this._chosen.set(await firstValueFrom(this.api.pushControllerChosen()));
  }

  about(about: NotifyAbout, id: string): Promise<NotificationAboutDto[]> {
    return firstValueFrom(this.api.pushControllerChosenAbout(about, id));
  }

  async choose(about: NotifyAbout, id: string, level: NotifyLevel): Promise<void> {
    await firstValueFrom(
      level === 'usual'
        ? this.api.pushControllerForget(about, id)
        : this.api.pushControllerChoose(about, id, { level }),
    );
    void this.load().catch(() => undefined);
  }
}
