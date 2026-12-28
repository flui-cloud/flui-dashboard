import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { StacksService as StacksApi } from '../../../core/api/api/stacks.service';
import { InstanceLimits, InstanceSettings } from './instance-limits';

/** How many temporary instances there may be, and how much each may use. */
@Injectable({ providedIn: 'root' })
export class InstanceLimitsService {
  private readonly api = inject(StacksApi);

  read(): Promise<InstanceSettings> {
    return firstValueFrom(this.api.stackInstanceSettingsControllerGet());
  }

  /** False only when the API has no such limits, or not for this person. A failure is told on the page. */
  async offered(): Promise<boolean> {
    try {
      await this.read();
      return true;
    } catch (error) {
      return !(error instanceof HttpErrorResponse && [403, 404].includes(error.status));
    }
  }

  save(limits: InstanceLimits): Promise<InstanceSettings> {
    return firstValueFrom(this.api.stackInstanceSettingsControllerSet(limits));
  }

  /** A limit left out goes back to its default, which only the API knows. */
  useDefaults(): Promise<InstanceSettings> {
    return firstValueFrom(this.api.stackInstanceSettingsControllerSet({}));
  }
}
