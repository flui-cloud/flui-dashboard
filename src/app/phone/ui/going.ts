import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

/** The tap was heard, and the page is on its way. */
@Component({
  selector: 'app-going',
  template: `
    @if (going()) {
      <span class="fa-going" role="status" aria-label="Opening"></span>
    }
  `,
})
export class PhoneGoing {
  private readonly router = inject(Router);
  protected readonly going = computed(() => !!this.router.currentNavigation());
}
