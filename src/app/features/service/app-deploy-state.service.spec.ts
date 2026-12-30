import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AvailableVersionDto } from '../../core/api/model/availableVersionDto';
import { AppDeployStateService } from './app-deploy-state.service';
import { AppRuntimeWebSocketService } from './app-runtime-websocket.service';
import { AppVersioningService } from './app-versioning.service';

const IMAGE = 'registry.example/acme/api:1.4.0';
const ONE = 'sha256:1111111111111111';
const OTHER = 'sha256:2222222222222222';

const version = (over: Partial<AvailableVersionDto>): AvailableVersionDto =>
  ({ tag: '1.4.0', imageRef: IMAGE, isCurrentlyDeployed: false, ...over }) as AvailableVersionDto;

describe('which version is being released', () => {
  let state: AppDeployStateService;
  const release = (targetImageRef: string, targetDigest?: string) =>
    state.startDeploy({ appId: 'a1', operationId: 'op1', targetImageRef, targetDigest });

  beforeEach(() => {
    const ignore = () => undefined;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AppRuntimeWebSocketService,
          useValue: {
            onGlobalOperationProgress: ignore,
            onGlobalOperationCompleted: ignore,
            onGlobalOperationFailed: ignore,
            ensureAppSubscription: ignore,
          },
        },
        { provide: AppVersioningService, useValue: { versions: signal([]) } },
      ],
    });
    state = TestBed.inject(AppDeployStateService);
  });

  it('is the one with the same name when only one side carries the digest', () => {
    release(`${IMAGE}@${ONE}`);
    expect(state.isReleasing(version({}))).toBeTrue();
    release(IMAGE);
    expect(state.isReleasing(version({ imageRef: `${IMAGE}@${ONE}` }))).toBeTrue();
  });

  it('is not the one whose name was moved to another image', () => {
    release(`${IMAGE}@${ONE}`);
    expect(state.isReleasing(version({ digest: ONE }))).toBeTrue();
    expect(state.isReleasing(version({ digest: OTHER }))).toBeFalse();
  });

  it('is not another version', () => {
    release(`${IMAGE}@${ONE}`);
    expect(state.isReleasing(version({ imageRef: 'registry.example/acme/api:1.3.0' }))).toBeFalse();
  });
});
