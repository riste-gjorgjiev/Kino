import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { LogModalRequest, LogSavedEvent } from '../models/log.models';
import { normalizePersonal } from '../personal/personal.service';

/** Root-owned modal request and save events, independent of routed page lifetime. */
@Injectable({ providedIn: 'root' })
export class LogModalService {
  private readonly requestState = signal<LogModalRequest | null>(null);
  readonly request = this.requestState.asReadonly();
  readonly saved = new Subject<LogSavedEvent>();

  open(request: LogModalRequest): void {
    this.requestState.set({
      target: { ...request.target },
      snapshot: { ...request.snapshot },
      personal: normalizePersonal(request.personal),
    });
  }

  close(): void {
    this.requestState.set(null);
  }

  reset(): void {
    this.close();
  }

  notifySaved(event: LogSavedEvent): void {
    this.saved.next(event);
  }
}
