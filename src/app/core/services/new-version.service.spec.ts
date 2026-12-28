import { TestBed } from '@angular/core/testing';
import { NewVersionService } from './new-version.service';

describe('NewVersionService', () => {
  const page = (script: string) => new Response(`<script src="${script}" type="module"></script>`);
  const look = async (answer: Promise<Response>) => {
    spyOn(globalThis, 'fetch').and.returnValue(answer);
    const version = TestBed.inject(NewVersionService);
    await version.look('main-AAAAAAAA.js');
    return version.ready();
  };

  it('knows when the server has another dashboard', async () =>
    expect(await look(Promise.resolve(page('main-BBBBBBBB.js')))).toBeTrue());

  it('says nothing about the same one', async () =>
    expect(await look(Promise.resolve(page('main-AAAAAAAA.js')))).toBeFalse());

  it('says nothing without an answer', async () =>
    expect(await look(Promise.reject(new Error('offline')))).toBeFalse());

  it('says nothing about a page that is not the dashboard', async () =>
    expect(await look(Promise.resolve(new Response('Bad gateway', { status: 502 })))).toBeFalse());
});
