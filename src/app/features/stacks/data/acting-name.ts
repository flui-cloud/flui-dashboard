import { Injectable, inject } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { PermissionService } from '../../../core/services/permission.service';
import { IamService } from '../../service/iam.service';

/** The name of a person Flui acts for, as far as whoever looks may know it. */
@Injectable({ providedIn: 'root' })
export class ActingName {
  private readonly auth = inject(AuthService);
  private readonly people = inject(IamService);
  private readonly permissions = inject(PermissionService);
  private asked = false;

  /** For somebody who may see who is here, and only once. */
  look(): void {
    if (this.asked || this.people.users().length || !this.permissions.can('iam:assign-role'))
      return;
    this.asked = true;
    this.people.loadUsers();
  }

  isMe(userId: string | null): boolean {
    return !!userId && userId === this.auth.currentUser()?.userId;
  }

  who(userId: string): string {
    if (this.isMe(userId)) return 'you';
    const person = this.people.users().find((user) => user.id === userId);
    return person?.displayName ?? 'another administrator';
  }

  of(userId: string): string {
    if (this.isMe(userId)) return 'in your name';
    const person = this.people.users().find((user) => user.id === userId);
    return person ? `in the name of ${person.displayName}` : 'in the name of another person';
  }
}
