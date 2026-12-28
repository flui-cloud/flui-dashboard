import { registerLocaleData } from '@angular/common';
import localeEnGb from '@angular/common/locales/en-GB';
import {
  ApplicationConfig,
  inject,
  LOCALE_ID,
  provideAppInitializer,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideEcharts } from 'ngx-echarts';
import { Renderer, type Tokens } from 'marked';
import { MARKED_OPTIONS, provideMarkdown } from 'ngx-markdown';
import { provideOAuthClient } from 'angular-oauth2-oidc';
import { firstValueFrom } from 'rxjs';

import { routes } from './app.routes';
import { Configuration } from './core/api';
import { AppConfigService } from './core/services/app-config.service';
import { LayoutService } from './core/services/layout.service';
import { NotificationService } from './core/services/notification.service';
import { OidcAuthService } from './core/services/oidc-auth.service';
import { PageLoadService } from './core/services/page-load.service';
import { SessionWatchService } from './core/services/session-watch.service';
import { AppInstallService } from './core/services/app-install.service';
import { NewVersionService } from './core/services/new-version.service';
import { PushService } from './core/services/push.service';
import { AuthService } from './core/services/auth.service';
import { TABLES_AS_CARDS } from './ui/patterns/table';
import { forgetStoredTokens } from './core/utils/stored-tokens';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { dashboardContractInterceptor } from './core/interceptors/dashboard-contract.interceptor';
import { offlineInterceptor } from './core/interceptors/offline.interceptor';
import { maskModeInterceptor } from './core/interceptors/mask-mode.interceptor';
import { sandboxFenceInterceptor } from './core/interceptors/sandbox-fence.interceptor';
import { apiErrorMessageInterceptor } from './core/interceptors/api-error-message.interceptor';

registerLocaleData(localeEnGb);

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: LOCALE_ID, useValue: 'en-GB' },
    { provide: TABLES_AS_CARDS, useFactory: () => inject(LayoutService).phone },
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withNavigationErrorHandler((e) => inject(PageLoadService).failed(e)),
    ),
    provideHttpClient(
      withXhr(),
      withInterceptors([
        authInterceptor,
        maskModeInterceptor,
        apiErrorMessageInterceptor,
        sandboxFenceInterceptor,
        dashboardContractInterceptor,
        offlineInterceptor,
      ]),
    ),
    provideEcharts(),
    provideMarkdown({
      markedOptions: {
        provide: MARKED_OPTIONS,
        useFactory: () => {
          const renderer = new Renderer();
          renderer.code = ({ text, lang }: Tokens.Code) => {
            const language = lang ?? 'text';
            const escaped = text
              .replaceAll('&', '&amp;')
              .replaceAll('<', '&lt;')
              .replaceAll('>', '&gt;');
            return `<div class="md-code-block"><div class="md-code-header"><span class="md-code-lang">${language}</span><span class="md-copy-btn" role="button" tabindex="0">Copy</span></div><pre><code>${escaped}</code></pre></div>`;
          };
          return { renderer };
        },
      },
    }),
    provideOAuthClient(),
    provideAppInitializer(async () => {
      const cfg = inject(AppConfigService);
      const oidc = inject(OidcAuthService);
      const auth = inject(AuthService);
      const apiConfig = inject(Configuration);

      await firstValueFrom(cfg.load());

      // Update basePath after config is loaded from config.json
      apiConfig.basePath = cfg.apiBaseUrl;

      if (cfg.authMode === 'oidc' && oidc.isVisitorSession()) {
        await oidc.init();
      } else if (!cfg.simulation) {
        forgetStoredTokens();
      }

      auth.refreshAuthState();
      await firstValueFrom(auth.loadCurrentUser());
    }),
    provideAppInitializer(() => {
      inject(NotificationService).bootstrapWebSocketListeners();
      inject(SessionWatchService).start();
      inject(NewVersionService).start();
      inject(AppInstallService).start();
      inject(PushService).start();
    }),
    {
      provide: Configuration,
      useFactory: (cfg: AppConfigService) =>
        new Configuration({ basePath: cfg.apiBaseUrl, withCredentials: true }),
      deps: [AppConfigService],
    },
  ],
};
