import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
// Imported: the build of the app reads this file too, and knows no globals of the runner.
import { beforeEach } from 'vitest';

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());

// The Party Builder keeps the party in the browser; no test starts with another test's party.
// Specs of the Pages Functions run in Node, which has no window.
beforeEach(() => globalThis.window?.localStorage.clear());
