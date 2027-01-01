import { computed, inject, signal } from '@angular/core';
import { AsyncValidatorFn, FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { DnsZoneResponseDto } from '../../../core/api/model/dnsZoneResponseDto';
import {
  DEFAULT_NAME_SERVERS,
  NameServersChoice,
  providerHasItsOwn,
} from '../../model/name-servers.models';
import { AutoscaleDefaults } from '../../model/autoscale.models';
import { NodeSizeOption, isControlClusterType } from '../../model/cluster.models';
import { SubnetInfo, VNetInfo } from '../../model/vnet.models';
import { ClusterService } from '../../service/cluster.service';
import { DnsZonesService } from '../../service/dns-zones.service';
import { PricingService } from '../../../shared/services/pricing.service';
import { ProviderWizardService } from '../../../shared/services/provider-wizard.service';
import {
  AvailabilityChoice,
  STANDARD_AVAILABILITY,
  STANDARD_DRAFT,
} from './cluster-availability-choice.component';
import { isSubnetUsable } from './cluster-create-network-model';

/** What a server of Flui needs, whatever less the provider would sell. */
const SMALLEST_DISK_GB = 20;
const SMALLEST_SHARED_GB = 10;

export class ClusterCreateState {
  private readonly fb = inject(FormBuilder);
  private readonly clusterService = inject(ClusterService);
  private readonly wizardService = inject(ProviderWizardService);
  readonly dnsZonesService = inject(DnsZonesService);
  readonly pricingService = inject(PricingService);

  basicConfigForm!: FormGroup;
  firewallConfigForm!: FormGroup;
  readonly formValid = signal<boolean>(false);
  readonly providerRefusal = signal<string | null>(null);
  readonly environmentNetwork = signal<{ name: string; ipRange: string } | null>(null);
  readonly overlayEnabled = signal(false);

  readonly selectedProvider = signal<string>('');
  readonly generatingName = signal(false);
  readonly selectedRegion = signal<string>('');
  readonly selectedServerTypeId = signal<string>('');
  readonly selectedSshKeyId = signal<string | undefined>(undefined);
  readonly selectedVNetId = signal<string | null>(null);
  readonly selectedSubnetId = signal<string | null>(null);
  readonly selectedVNetData = signal<VNetInfo | null>(null);

  readonly minNodes = signal<number>(1);
  readonly maxNodes = signal<number>(3);
  readonly fixedNodes = signal<number>(1);

  readonly availabilityDraft = signal(STANDARD_DRAFT);
  readonly availability = signal<AvailabilityChoice>(STANDARD_AVAILABILITY);
  readonly highlyAvailable = computed(() => this.availability().level === 'three-locations');
  readonly availabilityZones = computed(() =>
    [...this.availability().servers.map((s) => s.zone), ...this.availability().later].join(' · '),
  );
  readonly costedNodes = computed(() =>
    this.highlyAvailable() ? this.availability().servers.length : this.fixedNodes(),
  );

  readonly autoscaleDefaults = signal<AutoscaleDefaults | null>(null);

  private readonly pickedDiskGb = signal<number | null>(null);
  readonly smallestDiskGb = computed(() =>
    Math.max(this.selectedServerType()?.smallestDisk ?? 0, SMALLEST_DISK_GB),
  );
  readonly diskSizeGb = computed(() =>
    Math.max(this.pickedDiskGb() ?? this.selectedServerType()?.disk ?? 0, this.smallestDiskGb()),
  );

  readonly sharedStorageEnabled = signal<boolean>(true);
  private readonly pickedSharedGb = signal(20);
  readonly smallestSharedGb = computed(
    () =>
      this.wizardService.getProviderDefinition(this.selectedProvider())?.capabilities
        ?.smallestVolumeGb ?? SMALLEST_SHARED_GB,
  );
  readonly sharedStorageVolumeSizeGb = computed(() =>
    Math.max(this.pickedSharedGb(), this.smallestSharedGb(), SMALLEST_SHARED_GB),
  );

  readonly ownAddresses = computed(
    () =>
      !!this.wizardService.getProviderDefinition(this.selectedProvider())?.capabilities
        ?.ownAddresses,
  );
  readonly endpointHostnameMode = signal<'ip' | 'domain'>('ip');
  readonly selectedDnsZoneId = signal<string | null>(null);

  readonly fluiBuildsNetwork = signal(true);
  readonly fluiNetworkCidr = signal('');
  readonly showNetworkHelp = signal(false);

  readonly pickedNameServers = signal<NameServersChoice | null>(DEFAULT_NAME_SERVERS);
  /** Null while what is written cannot be used. */
  readonly nameServers = computed(() => {
    const picked = this.pickedNameServers();
    return picked?.source === 'provider' && !providerHasItsOwn(this.selectedProvider())
      ? DEFAULT_NAME_SERVERS
      : picked;
  });

  readonly dnsZones = computed(() => this.dnsZonesService.zones());

  readonly selectedZone = computed<DnsZoneResponseDto | null>(() => {
    const id = this.selectedDnsZoneId();
    return id ? (this.dnsZones().find((z) => z.id === id) ?? null) : null;
  });

  readonly selectedServerType = computed(() => {
    const cacheKey = `${this.selectedProvider()}:${this.selectedRegion()}`;
    const serverTypes = this.wizardService.serverTypesData()[cacheKey] || [];
    return serverTypes.find((st) => st.id === this.selectedServerTypeId()) ?? null;
  });

  readonly currency = computed(() => this.selectedServerType()?.currency ?? 'EUR');

  readonly needsDiskConfig = computed(() => this.selectedServerType()?.storageType === 'network');

  /** The disk each server is created with. */
  readonly nodeDiskGb = computed(() =>
    this.needsDiskConfig() ? this.diskSizeGb() : (this.selectedServerType()?.disk ?? 0),
  );

  readonly nodeCostPerHour = computed(() => {
    const size = this.selectedServerType();
    return !size || size.unpriced ? null : this.pricingService.hourlyOf(size, this.nodeDiskGb());
  });

  readonly nodeCostPerMonth = computed(() => {
    const size = this.selectedServerType();
    return !size || size.unpriced ? null : this.pricingService.monthlyOf(size, this.nodeDiskGb());
  });

  readonly controlClusterProvider = computed<string | null>(() => {
    const observability = this.clusterService
      .clusters()
      .find((c) => isControlClusterType(c.clusterType));
    return observability?.provider ?? null;
  });

  readonly lockedProvider = computed<string | null>(() => null);

  readonly vnetRequired = computed<boolean>(() => {
    const provider = this.selectedProvider();
    if (!provider) return false;
    return this.wizardService.getProviderDefinition(provider)?.capabilities?.vnetRequired ?? false;
  });

  /** Where the firewall runs on the servers themselves, port 22 is never narrowed: a wrong address would lock Flui out. */
  readonly sshAlwaysOpen = computed<boolean>(
    () =>
      this.wizardService.getProviderDefinition(this.selectedProvider())?.capabilities?.firewall
        ?.supportsSshAllowlist === false,
  );

  readonly canBuildNetwork = computed<boolean>(() => {
    const provider = this.selectedProvider();
    if (!provider) return false;
    return (
      this.wizardService.getProviderDefinition(provider)?.capabilities?.supportsFluiManagedVNet ??
      false
    );
  });

  /** The provider has networks of its own, so Flui can create one there for the cluster. */
  readonly canCreateNetwork = computed<boolean>(() => {
    const capabilities = this.wizardService.getProviderDefinition(
      this.selectedProvider(),
    )?.capabilities;
    return !!capabilities?.vnetTopology && !capabilities.supportsFluiManagedVNet;
  });

  /** No network to choose: it comes with the cluster. */
  readonly networkComesWithCluster = computed(
    () => this.fluiBuildsNetwork() && (this.canBuildNetwork() || this.canCreateNetwork()),
  );

  readonly pricingUrl = computed<string | null>(() => {
    const provider = this.selectedProvider();
    if (!provider) return null;
    return this.wizardService.getProviderDefinition(provider)?.pricingUrl ?? null;
  });

  private readonly controlCluster = computed(
    () => this.clusterService.clusters().find((c) => isControlClusterType(c.clusterType)) ?? null,
  );

  readonly isCrossProviderWorkload = computed<boolean>(() => {
    const control = this.controlClusterProvider();
    const workload = this.selectedProvider();
    return !!control && !!workload && control !== workload;
  });

  readonly managedFirewallRules = computed(() => {
    if (!this.isCrossProviderWorkload() || this.overlayEnabled()) return [];
    return [
      {
        description: 'Kubernetes API, control-plane access',
        protocol: 'TCP',
        port: '6443',
        direction: 'IN',
        source: this.controlCluster()?.name ?? 'control cluster',
      },
    ];
  });

  initializeForms(nameValidator: AsyncValidatorFn): void {
    this.basicConfigForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)], [nameValidator]],
    });

    this.firewallConfigForm = this.fb.group({
      enabled: [true],
      rules: this.fb.array([]),
    });
  }

  getFirewallRulesArray(): FormArray {
    return this.firewallConfigForm.get('rules') as FormArray;
  }

  isNetworkStepValid(): boolean {
    return !!this.nameServers() && this.isNetworkChosen();
  }

  private isNetworkChosen(): boolean {
    if (this.environmentNetwork() || this.networkComesWithCluster()) return true;
    if (this.vnetRequired()) return !!this.selectedVNetId() && this.hasUsableSubnetSelected();
    if (this.selectedVNetId()) return this.hasUsableSubnetSelected();
    return true;
  }

  private hasUsableSubnetSelected(): boolean {
    const subnet = this.selectedVNetData()?.subnets.find((s) => s.id === this.selectedSubnetId());
    return !!subnet && this.isSubnetUsable(subnet);
  }

  isSubnetUsable(subnet: SubnetInfo): boolean {
    return isSubnetUsable(subnet, this.selectedRegion());
  }

  getSelectedSubnet() {
    const vnetData = this.selectedVNetData();
    const subnetId = this.selectedSubnetId();
    if (!vnetData || !subnetId) return null;
    return vnetData.subnets.find((s) => s.id === subnetId);
  }

  canComplete(): boolean {
    const vnetOk = this.isNetworkStepValid();
    return (
      this.basicConfigForm.valid &&
      !!this.selectedProvider() &&
      !!this.selectedRegion() &&
      !!this.selectedServerTypeId() &&
      this.availability().ready &&
      vnetOk
    );
  }

  setMinNodes(count: number): void {
    this.minNodes.set(count);
  }

  setMaxNodes(count: number): void {
    this.maxNodes.set(count);
  }

  setFixedNodes(count: number): void {
    this.fixedNodes.set(count);
  }

  setDiskSizeGb(value: number): void {
    this.pickedDiskGb.set(Math.min(500, Math.max(5, value || 5)));
  }

  setSharedStorageEnabled(enabled: boolean): void {
    this.sharedStorageEnabled.set(enabled);
  }

  setSharedStorageVolumeSizeGb(value: number): void {
    this.pickedSharedGb.set(Math.min(1000, value || 0));
  }

  getClusterName(): string {
    return this.basicConfigForm?.get('name')?.value || '';
  }

  getSelectedProviderName(): string {
    const provider = this.wizardService
      .providersData()
      .find((p) => p.id === this.selectedProvider());
    return provider?.name || '';
  }

  getSelectedRegionName(): string {
    const regions = this.wizardService.regionsData()[this.selectedProvider()] || [];
    const region = regions.find((r) => r.id === this.selectedRegion());
    return region?.name || '';
  }

  getSelectedServerType(): NodeSizeOption | undefined {
    const cacheKey = `${this.selectedProvider()}:${this.selectedRegion()}`;
    const serverTypes = this.wizardService.serverTypesData()[cacheKey] || [];
    return serverTypes.find((st) => st.id === this.selectedServerTypeId());
  }

  /** Empty where the provider publishes no price. */
  getEstimatedMonthlyCost(): string {
    if (!this.getSelectedServerType()) return '0.00';
    const planned = this.highlyAvailable() ? this.availability().pricePerMonth : null;
    if (planned !== null) return planned.toFixed(2);

    const node = this.nodeCostPerMonth();
    return node === null ? '' : (node * this.costedNodes()).toFixed(2);
  }

  getSshKeyById(keyId: string) {
    return this.wizardService.sshKeysData().find((key) => key.id === keyId);
  }
}
