import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
// Imported: the build of the app reads this file too, and knows no globals of the runner.
import { beforeEach } from 'vitest';

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());

// The Encounter Simulator keeps the party in the browser; no test starts with another test's party.
// Specs of the Pages Functions run in Node, which has no window.
beforeEach(() => globalThis.window?.localStorage.clear());

// jsdom has no modal dialogs: enough of them to say whether one is open.
const dialog = globalThis.HTMLDialogElement?.prototype;
if (dialog && !dialog.showModal) {
  dialog.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  dialog.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}
