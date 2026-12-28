import { Component } from '@angular/core';
import { FlDialog } from '../../../ui/overlays/dialog-frame';
import { PhoneCode } from './phone-code.component';

@Component({
  selector: 'app-phone-dialog',
  imports: [FlDialog, PhoneCode],
  template: `<fl-dialog title="Flui on your phone"><app-phone-code /></fl-dialog>`,
})
export class PhoneDialog {}
