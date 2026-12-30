import { Injectable, inject } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, catchError, of } from 'rxjs';
import { LayoutService } from '../core/services/layout.service';

/** On a phone the screens of the app are fetched before they are asked for. */
@Injectable({ providedIn: 'root' })
export class PhonePreload implements PreloadingStrategy {
  private readonly layout = inject(LayoutService);

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (!route.data?.['app'] || !this.layout.phone()) return of(null);
    return load().pipe(catchError(() => of(null)));
  }
}
