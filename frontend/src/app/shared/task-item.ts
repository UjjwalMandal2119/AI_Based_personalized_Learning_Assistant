import { Component, input, output } from '@angular/core';
import { DatePipe, LowerCasePipe } from '@angular/common';
import { StudyTask, TaskPriority } from '../core/models';

@Component({
  selector: 'app-task-item',
  standalone: true,
  imports: [DatePipe, LowerCasePipe],
  template: `
    <article class="task-item" [class.is-complete]="task().completed">
      <label class="task-check">
        <input type="checkbox" [checked]="task().completed"
               [attr.aria-label]="'Mark ' + task().title + (task().completed ? ' incomplete' : ' complete')"
               (change)="onToggle($event)">
        <span class="checkmark" aria-hidden="true"></span>
      </label>
      <div class="task-copy">
        <div class="task-title-row">
          <h3>{{ task().title }}</h3>
          <span class="task-priority-badge"
                [class.priority-high]="(task().priority ?? 'MEDIUM') === 'HIGH'"
                [class.priority-medium]="(task().priority ?? 'MEDIUM') === 'MEDIUM'"
                [class.priority-low]="(task().priority ?? 'MEDIUM') === 'LOW'">
            {{ task().priority ?? 'MEDIUM' }}
          </span>
          @if (task().aiGenerated === true) {
            <span class="task-ai-badge">AI</span>
          }
        </div>
        @if (task().description) { <p>{{ task().description }}</p> }
        <div class="task-meta">
          <span>{{ task().taskType | lowercase }}</span>
          <span>{{ task().estimatedMinutes }} min</span>
          @if (task().dueDate) { <span>Due {{ task().dueDate | date:'mediumDate' }}</span> }
        </div>
      </div>
      <div class="task-actions">
        <select class="task-priority-select"
                [value]="task().priority ?? 'MEDIUM'"
                [attr.aria-label]="'Change priority for ' + task().title"
                (change)="onPriorityChange($event)">
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
      </div>
    </article>
  `,
})
export class TaskItemComponent {
  readonly task = input.required<StudyTask>();
  readonly completionChange = output<{ id: string; completed: boolean }>();
  readonly priorityChange = output<{ id: string; priority: TaskPriority }>();

  onToggle(event: Event): void {
    this.completionChange.emit({
      id: this.task().id,
      completed: (event.target as HTMLInputElement).checked,
    });
  }

  onPriorityChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) return;
    const priority = event.target.value;
    if (priority === 'HIGH' || priority === 'MEDIUM' || priority === 'LOW') {
      this.priorityChange.emit({ id: this.task().id, priority });
    }
  }
}
