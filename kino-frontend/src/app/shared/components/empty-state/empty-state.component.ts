import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-empty-state',
  imports: [RouterLink],
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.css',
})
export class EmptyStateComponent {
  @Input() title = 'Nothing here yet';
  @Input() message = '';
  @Input() actionLabel = '';
  @Input() actionClass = '';
  @Input() actionLink: any[] | null = null;
  @Input() icon: 'empty' | 'search' | 'error' = 'empty';
  @Output() action = new EventEmitter<void>();
}
