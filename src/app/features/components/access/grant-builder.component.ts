import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { provideIcons } from '@ng-icons/core';
import { lucideCirclePlus } from '@ng-icons/lucide';
import { FlField } from '../../../ui/patterns/field';
import { FlPanel } from '../../../ui/patterns/panel';
import { FlButton } from '../../../ui/primitives/button';
import { FlIcon } from '../../../ui/primitives/icon';
import { FlTag } from '../../../ui/primitives/tag';
import { IamService } from '../../service/iam.service';
import {
  AccessPrincipal,
  AccessRole,
  AccessScope,
  GrantDuration,
  PLATFORM_OPERATOR_ROLE,
  INSTALLATION_KEYS_ROLE,
  ScopeKind,
  formatWhen,
  grantExpiry,
} from '../../model/iam.model';

@Component({
  selector: 'app-grant-builder',
  imports: [FlField, FlPanel, FlButton, FlIcon, FlTag],
  providers: [provideIcons({ lucideCirclePlus })],
  host: { class: 'block' },
  templateUrl: './grant-builder.component.html',
})
export class GrantBuilderComponent implements OnInit {
  protected readonly iam = inject(IamService);
  protected readonly platformOperator = PLATFORM_OPERATOR_ROLE;

  readonly presetRole = input<AccessRole | null>(null);
  readonly presetDuration = input<GrantDuration | null>(null);

  readonly durations: { key: GrantDuration; label: string }[] = [
    { key: 'never', label: 'Never' },
    { key: '8h', label: 'In 8 hours' },
    { key: '1d', label: 'In 1 day' },
    { key: '7d', label: 'In 7 days' },
    { key: 'date', label: 'On a date' },
  ];

  readonly principalKey = signal<string>('');
  readonly role = signal<AccessRole>('viewer');
  readonly scopeKind = signal<ScopeKind>('everything');
  readonly clusterId = signal<string>('');
  readonly project = signal<string>('');
  readonly kindValue = signal<string>('');
  readonly selectedApps = signal<string[]>([]);
  readonly sectionKey = signal<string>('');
  readonly selectedTags = signal<string[]>([]);
  readonly duration = signal<GrantDuration>('never');
  readonly endDate = signal<string>('');

  ngOnInit(): void {
    const role = this.presetRole();
    if (role) this.onRoleChosen(role);
    const duration = this.presetDuration();
    if (duration) this.duration.set(duration);
  }

  /** Whether the scope is fixed by the role rather than chosen. */
  readonly scopeFixed = computed(() => this.role() === INSTALLATION_KEYS_ROLE);

  readonly expiryPreview = computed(() => grantExpiry(this.duration(), this.endDate()));

  readonly endValid = computed(() => {
    if (this.duration() === 'never') return true;
    const at = this.expiryPreview();
    return !!at && at.getTime() > Date.now();
  });

  readonly principal = computed<AccessPrincipal | null>(() => {
    const key = this.principalKey();
    if (!key) return null;
    const [type, ref] = key.split('::');
    return { type: type as AccessPrincipal['type'], ref };
  });

  readonly scope = computed<AccessScope | null>(() => {
    switch (this.scopeKind()) {
      case 'everything':
        return { type: 'global' };
      case 'kind':
        return this.kindValue() ? { type: 'selector', selector: { kind: this.kindValue() } } : null;
      case 'cluster':
        return this.clusterId() ? { type: 'cluster', cluster: this.clusterId() } : null;
      case 'project':
        return this.project() ? { type: 'selector', selector: { project: this.project() } } : null;
      case 'app':
        return this.selectedApps().length
          ? { type: 'selector', selector: { slugs: this.selectedApps() } }
          : null;
      case 'tag':
        return this.selectedTags().length
          ? { type: 'selector', selector: { tags: this.selectedTags() } }
          : null;
      case 'section':
        return this.sectionKey() ? { type: 'section', section: this.sectionKey() } : null;
    }
  });

  readonly matchedApps = computed(() => {
    const s = this.scope();
    return s ? this.iam.matchApps(s) : [];
  });

  readonly canSave = computed(() => !!this.principal() && !!this.scope() && this.endValid());

  readonly compiled = computed(() => JSON.stringify(this.scope()));

  readonly sentence = computed(() => {
    const p = this.principal();
    if (!p) return 'Pick who this grant is for.';
    const who = this.iam.principalDisplay(p);
    const roleName = this.iam.roleName(this.role());
    const at = this.expiryPreview();
    const until = at ? ` until ${formatWhen(at)}` : '';
    return `${who} can ${roleName} on ${this.scopeLabel()}${until}`;
  });

  private scopeLabel(): string {
    switch (this.scopeKind()) {
      case 'everything':
        return 'everything';
      case 'kind':
        return this.kindValue() ? `${this.kindValue().toLowerCase()} apps` : 'apps of a kind…';
      case 'cluster':
        return this.clusterId()
          ? `cluster ${this.iam.clusterName(this.clusterId())}`
          : 'a cluster…';
      case 'project':
        return this.project() ? `project ${this.project()}` : 'a project…';
      case 'app':
        return this.selectedApps().length ? `apps ${this.selectedApps().join(', ')}` : 'apps…';
      case 'tag':
        return this.selectedTags().length
          ? `apps tagged ${this.selectedTags().join(', ')}`
          : 'tagged apps…';
      case 'section':
        return this.sectionKey()
          ? `section ${this.iam.sectionName(this.sectionKey())}`
          : 'a section…';
    }
  }

  protected value(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }

  protected titleCase(k: string): string {
    return k ? k.charAt(0).toUpperCase() + k.slice(1).toLowerCase() : k;
  }

  onPrincipal(e: Event): void {
    this.principalKey.set(this.value(e));
  }

  onRole(e: Event): void {
    this.onRoleChosen(this.value(e) as AccessRole);
  }

  private onRoleChosen(role: AccessRole): void {
    this.role.set(role);
    const temporary = role === PLATFORM_OPERATOR_ROLE || role === INSTALLATION_KEYS_ROLE;
    if (temporary && this.duration() === 'never') this.duration.set('1d');
    if (role === INSTALLATION_KEYS_ROLE) this.scopeKind.set('everything');
  }

  onDuration(e: Event): void {
    this.duration.set(this.value(e) as GrantDuration);
  }

  onScopeKind(e: Event): void {
    this.scopeKind.set(this.value(e) as ScopeKind);
  }

  toggleTag(t: string): void {
    this.selectedTags.update((tags) =>
      tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t],
    );
  }

  toggleApp(slug: string): void {
    this.selectedApps.update((apps) =>
      apps.includes(slug) ? apps.filter((x) => x !== slug) : [...apps, slug],
    );
  }

  save(): void {
    const principal = this.principal();
    const scope = this.scope();
    if (!principal || !scope || !this.endValid()) return;
    this.iam.addGrant(
      { principal, role: this.role(), scope },
      grantExpiry(this.duration(), this.endDate()),
    );
    this.clusterId.set('');
    this.project.set('');
    this.kindValue.set('');
    this.selectedApps.set([]);
    this.sectionKey.set('');
    this.selectedTags.set([]);
    this.scopeKind.set('everything');
  }
}
