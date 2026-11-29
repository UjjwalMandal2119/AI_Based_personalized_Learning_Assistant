import { Component, OnInit, inject } from '@angular/core';
import { DatePipe, LowerCasePipe, PercentPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError, timeout } from 'rxjs';
import {
  AiRecommendation,
  CreateTaskRequest,
  DailyBrief,
  Dashboard,
  StudyTask,
  TaskPriority,
  UpdateTaskRequest,
} from '../core/models';
import { LearningService } from '../core/learning.service';
import { DashboardCardComponent } from '../shared/dashboard-card';
import { ErrorMessageComponent } from '../shared/error-message';
import { TaskItemComponent } from '../shared/task-item';

const DASHBOARD_REQUEST_TIMEOUT_MS = 15_000;
const AI_REQUEST_TIMEOUT_MS = 65_000;

@Component({
  standalone: true,
  imports: [DatePipe, LowerCasePipe, PercentPipe, ReactiveFormsModule, RouterLink,
    DashboardCardComponent, ErrorMessageComponent, TaskItemComponent],
  template: `
    <main class="page-shell" id="main-content">
      @if (!dashboard && loading) {
        <section class="dashboard-skeleton" aria-label="Loading dashboard" aria-busy="true">
          <div class="skeleton-welcome" aria-hidden="true">
            <span class="skeleton-bar skeleton-eyebrow"></span>
            <span class="skeleton-bar skeleton-welcome-title"></span>
            <span class="skeleton-bar skeleton-welcome-copy"></span>
          </div>
          <div class="skeleton-stats-grid" aria-hidden="true">
            @for (metric of [0, 1, 2, 3]; track metric) {
              <article class="skeleton-card skeleton-metric">
                <span class="skeleton-bar skeleton-metric-label"></span>
                <span class="skeleton-bar skeleton-metric-value"></span>
                <span class="skeleton-bar skeleton-metric-note"></span>
              </article>
            }
          </div>
          <div class="skeleton-dashboard-columns" aria-hidden="true">
            <div class="skeleton-main-stack">
              <article class="skeleton-card skeleton-goals">
                <span class="skeleton-bar skeleton-card-title"></span>
                <span class="skeleton-bar skeleton-list-row"></span>
                <span class="skeleton-bar skeleton-list-row"></span>
              </article>
              <article class="skeleton-card skeleton-activity">
                <span class="skeleton-bar skeleton-card-title"></span>
                <span class="skeleton-bar skeleton-list-row"></span>
              </article>
            </div>
            <aside class="skeleton-card skeleton-focus">
              <h2>Today's Focus</h2>
              @for (task of [0, 1, 2]; track task) {
                <span class="skeleton-bar skeleton-focus-task"></span>
              }
            </aside>
          </div>
        </section>
      }

      @if (refreshing && dashboard) {
        <p class="dashboard-refresh-status" role="status">Refreshing your learning space…</p>
      }
      @if (error) {
        <section class="dashboard-error-banner" role="alert">
          <p>{{ error }}</p>
          <button class="button button-secondary button-small" type="button" (click)="load()" [disabled]="loading">
            Retry
          </button>
        </section>
      }
      @if (dashboard; as data) {

        <!-- Welcome row -->
        <section class="welcome-row">
          <div>
            <p class="eyebrow">{{ today | date:'EEEE, MMMM d' }}</p>
            <h1>Good to see you, {{ data.displayName }} <span aria-hidden="true">✦</span></h1>
            <p class="muted">A focused session today brings you closer to what you want to achieve.</p>
          </div>
          <a class="button button-primary" routerLink="/goals/new">＋ Create a learning goal</a>
        </section>

        <!-- Stats row -->
        <section class="stats-grid" aria-label="Learning progress">
          <app-dashboard-card title="Active goals">
            <div class="stat-value">{{ data.activeGoals.length }}</div>
            <p class="stat-note">Keep your momentum going</p>
          </app-dashboard-card>
          <app-dashboard-card title="Tasks completed">
            <div class="stat-value">{{ data.completedTasks }}</div>
            <p class="stat-note">Every finished task counts</p>
          </app-dashboard-card>
          <app-dashboard-card title="Tasks remaining">
            <div class="stat-value">{{ data.remainingTasks }}</div>
            <p class="stat-note">Ready when you are</p>
          </app-dashboard-card>
          <app-dashboard-card title="Overall progress">
            <div class="stat-value">{{ progress | percent }}</div>
            <div class="progress-track" role="progressbar" [attr.aria-valuenow]="progress * 100"
                 aria-valuemin="0" aria-valuemax="100" aria-label="Completed task progress">
              <span [style.width.%]="progress * 100"></span>
            </div>
            <p class="stat-note">Across your study tasks</p>
          </app-dashboard-card>
        </section>

        <!-- Daily Learning Brief -->
        @if (briefError) {
          <section class="dashboard-error-banner brief-error-banner" role="alert">
            <p>{{ briefError }}</p>
            <button class="button button-secondary button-small" type="button"
                    (click)="retryDailyBrief()" [disabled]="loadingBrief">
              Retry
            </button>
          </section>
        }
        @if (dailyBrief; as brief) {
          <section class="daily-brief" aria-label="Daily learning brief">
            <div class="brief-header">
              <div>
                <p class="eyebrow">📋 Daily Learning Brief</p>
                <h2>{{ brief.dailyObjective }}</h2>
              </div>
              <button class="button button-secondary button-small" (click)="refreshDailyBrief()" [disabled]="loadingBrief" aria-label="Refresh brief">
                {{ loadingBrief ? '⟳' : '↻ Refresh' }}
              </button>
            </div>
            <div class="brief-grid">
              <div class="brief-section">
                <h3>Focus Today</h3>
                <p class="brief-text">{{ brief.focusSummary }}</p>
              </div>
              <div class="brief-section">
                <h3>Priority Tasks</h3>
                <p class="brief-text">{{ brief.priorityTasks }}</p>
              </div>
              <div class="brief-section">
                <h3>Revision Topics</h3>
                <p class="brief-text">{{ brief.revisionTopics }}</p>
              </div>
            </div>
            @if (brief.recommendedActions.length) {
              <div class="brief-actions">
                <h3>Recommended Actions</h3>
                <ul class="action-list">
                  @for (action of brief.recommendedActions; track $index) {
                    <li>{{ action }}</li>
                  }
                </ul>
              </div>
            }
          </section>
        } @else if (!loadingBrief && !briefError && dashboard && dashboard.activeGoals.length) {
          <section class="daily-brief brief-empty" aria-label="Daily learning brief">
            <div class="brief-inner">
              <p class="muted">Your personalized daily brief is ready to generate.</p>
              <button class="button button-primary" (click)="refreshDailyBrief()" [disabled]="loadingBrief">
                {{ loadingBrief ? 'Generating…' : '✦ Generate Daily Brief' }}
              </button>
            </div>
          </section>
        }

        <!-- AI Coach panel (full width, above columns) -->
        @if (data.aiRecommendation; as rec) {
          <section class="ai-coach-panel" aria-label="AI Learning Coach">
            <div class="ai-coach-inner">
              <div class="ai-coach-header">
                <span class="ai-coach-icon" aria-hidden="true">✦</span>
                <div>
                  <p class="eyebrow" style="color:#9a6a35">AI Learning Coach</p>
                  <h2 style="margin-bottom:0">{{ rec.title }}</h2>
                </div>
                <button class="button button-secondary button-small ai-coach-refresh"
                        type="button" [disabled]="generatingRec"
                        (click)="refreshRecommendation()"
                        [attr.aria-busy]="generatingRec">
                  {{ generatingRec ? 'Thinking…' : '↻ Refresh' }}
                </button>
              </div>
              @if (recError) {
                <app-error-message [message]="recError" />
              }
              <p class="ai-coach-body">{{ rec.recommendation }}</p>
              <p class="ai-coach-reason"><strong>Why:</strong> {{ rec.reason }}</p>
              @if (rec.suggestedActions.length) {
                <ul class="ai-coach-actions">
                  @for (action of rec.suggestedActions; track $index) {
                    <li>{{ action }}</li>
                  }
                </ul>
              }
              <div class="ai-coach-footer">
                <span class="count-pill">{{ rec.topic }}</span>
                <span class="count-pill">{{ rec.activityType | lowercase }}</span>
                <span class="count-pill">{{ rec.estimatedMinutes }} min</span>
                @if (rec.providerName) {
                  <span class="count-pill provider-pill" [class.fallback-pill]="rec.fallbackUsed"
                        [title]="rec.fallbackUsed ? 'Generated by fallback provider' : 'Generated by primary provider'">
                    {{ rec.providerName }}
                  </span>
                }
                @if (rec.learningGoalId) {
                  <a class="button button-primary button-small"
                     [routerLink]="['/goals', rec.learningGoalId]">Start now →</a>
                }
              </div>
            </div>
          </section>
        } @else if (!generatingRec) {
          <section class="ai-coach-panel ai-coach-empty" aria-label="AI Learning Coach">
            <div class="ai-coach-inner">
              <div class="ai-coach-header">
                <span class="ai-coach-icon" aria-hidden="true">✦</span>
                <div>
                  <p class="eyebrow" style="color:#9a6a35">AI Learning Coach</p>
                  <h2 style="margin-bottom:0">Get a personalised recommendation</h2>
                </div>
              </div>
              <p class="muted">Your AI coach analyses your goals and tasks to suggest what to study next.</p>
              @if (recError) { <app-error-message [message]="recError" /> }
              @if (data.activeGoals.length) {
                <button class="button button-primary" type="button" (click)="refreshRecommendation()">
                  ✦ Generate recommendation
                </button>
              } @else {
                <p class="muted" style="font-size:0.85rem">Create a learning goal first to unlock AI recommendations.</p>
              }
            </div>
          </section>
        } @else {
          <section class="ai-coach-panel" aria-label="AI Learning Coach">
            <div class="ai-coach-inner">
              <p class="loading" role="status" style="padding:0;text-align:left">
                ✦ Your AI coach is thinking…
              </p>
            </div>
          </section>
        }

        <!-- Main columns -->
        <section class="dashboard-columns">
          <div class="dashboard-main">

            <!-- Learning goals -->
            <app-dashboard-card title="Your learning goals">
              @if (data.activeGoals.length) {
                <div class="goal-list">
                  @for (goal of data.activeGoals; track goal.id) {
                    <a class="goal-row" [routerLink]="['/goals', goal.id]">
                      <span class="goal-icon" aria-hidden="true">{{ goal.subject.slice(0, 1) }}</span>
                      <span class="goal-copy">
                        <strong>{{ goal.title }}</strong>
                        <small>{{ goal.subject }} · {{ goal.topic }} · {{ goal.proficiencyLevel | lowercase }}</small>
                        @if (goal.targetDate) {
                          <small style="color:var(--orange)">Target: {{ goal.targetDate | date:'mediumDate' }}</small>
                        }
                      </span>
                      <span class="goal-arrow" aria-hidden="true">↗</span>
                    </a>
                  }
                </div>
              } @else {
                <div class="empty-state">
                  <span class="empty-icon" aria-hidden="true">✧</span>
                  <h3>Your next goal starts here</h3>
                  <p>Choose a topic you're curious about and make a plan.</p>
                  <a class="text-link" routerLink="/goals/new">Create your first goal →</a>
                </div>
              }
            </app-dashboard-card>

            <!-- Recent activity -->
            <app-dashboard-card title="Recent learning activity">
              @if (data.recentActivity.length) {
                <div class="task-list">
                  @for (task of data.recentActivity; track task.id) {
                    <app-task-item [task]="task" (completionChange)="toggleTask($event)"
                                   (priorityChange)="updateTaskPriority($event)" />
                  }
                </div>
              } @else {
                <p class="empty-line">Completed tasks will show up here.</p>
              }
            </app-dashboard-card>

          </div>
          <aside class="dashboard-side">

            <!-- Today's focus -->
            <app-dashboard-card title="Today's focus">
              <form class="quick-todo-form" [formGroup]="quickTaskForm" (ngSubmit)="quickAddTask()">
                <div class="quick-todo-fields">
                  <div>
                    <label class="field-label" for="quickTodoGoal">Learning goal</label>
                    <select id="quickTodoGoal" formControlName="goalId" [disabled]="!data.activeGoals.length">
                      @if (!data.activeGoals.length) {
                        <option value="">Create a goal first</option>
                      } @else {
                        @for (goal of data.activeGoals; track goal.id) {
                          <option [value]="goal.id">{{ goal.title }}</option>
                        }
                      }
                    </select>
                  </div>
                  <div>
                    <label class="field-label" for="quickTodoTitle">Task</label>
                    <input id="quickTodoTitle" formControlName="title" maxlength="160"
                           placeholder="Add a quick study task">
                  </div>
                  <div>
                    <label class="field-label" for="quickTodoPriority">Priority</label>
                    <select id="quickTodoPriority" formControlName="priority">
                      <option value="HIGH">High</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="LOW">Low</option>
                    </select>
                  </div>
                </div>
                <div class="quick-todo-actions">
                  <button class="button button-primary button-small" type="submit"
                          [disabled]="quickTaskForm.invalid || savingQuickTask || !data.activeGoals.length"
                          [attr.aria-busy]="savingQuickTask">
                    {{ savingQuickTask ? 'Adding…' : '＋ Add Todo' }}
                  </button>
                  <button class="button button-secondary button-small" type="button"
                          (click)="generateQuickPlan()"
                          [disabled]="generatingQuickPlan || !quickTaskForm.controls.goalId.value"
                          [attr.aria-busy]="generatingQuickPlan">
                    {{ generatingQuickPlan ? 'Planning…' : '✨ AI Plan' }}
                  </button>
                </div>
              </form>
              @if (quickTodoError) { <app-error-message [message]="quickTodoError" /> }
              @if (quickTodoStatus) { <p class="quick-todo-status" role="status">{{ quickTodoStatus }}</p> }
              @if (data.tasksDueToday.length) {
                <div class="task-list">
                  @for (task of data.tasksDueToday; track task.id) {
                    <app-task-item [task]="task" (completionChange)="toggleTask($event)"
                                   (priorityChange)="updateTaskPriority($event)" />
                  }
                </div>
              } @else {
                <div class="empty-state compact">
                  <h3>Room to breathe</h3>
                  <p>No tasks due today. Enjoy the space or get ahead.</p>
                </div>
              }
            </app-dashboard-card>

            <!-- Coming up -->
            <app-dashboard-card title="Coming up">
              @if (data.upcomingTasks.length) {
                <div class="task-list">
                  @for (task of data.upcomingTasks; track task.id) {
                    <app-task-item [task]="task" (completionChange)="toggleTask($event)"
                                   (priorityChange)="updateTaskPriority($event)" />
                  }
                </div>
              } @else {
                <p class="empty-line">Nothing coming up in the next week.</p>
              }
            </app-dashboard-card>

          </aside>
        </section>
      }
    </main>
  `,
  styles: [`
    .ai-coach-panel {
      margin-bottom: 1.25rem;
      border: 1px solid #e8d9b8;
      border-radius: 16px;
      background: linear-gradient(135deg, #fffdf7 0%, #fdf6e8 100%);
      box-shadow: 0 8px 24px rgba(180, 130, 50, 0.07);
    }
    .ai-coach-empty {
      border-color: rgba(222, 230, 222, 0.9);
      background: linear-gradient(135deg, #fff 0%, #fbfdf9 100%);
      box-shadow: var(--shadow-card, 0 12px 32px rgba(29,51,39,0.045));
    }
    .ai-coach-inner { padding: 1.5rem 1.75rem; }
    .ai-coach-header {
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .ai-coach-icon {
      display: grid;
      place-items: center;
      flex: 0 0 42px;
      height: 42px;
      border-radius: 14px;
      background: #fbf0df;
      color: #a87542;
      font-size: 1.25rem;
    }
    .ai-coach-header > div { flex: 1; min-width: 0; }
    .ai-coach-refresh { margin-left: auto; white-space: nowrap; }
    .ai-coach-body {
      color: var(--ink, #20302a);
      font-size: 0.97rem;
      line-height: 1.7;
      margin-bottom: 0.6rem;
    }
    .ai-coach-reason {
      color: var(--muted, #6b7770);
      font-size: 0.85rem;
      line-height: 1.6;
      margin-bottom: 0.9rem;
    }
    .ai-coach-actions {
      margin: 0 0 1rem;
      padding-left: 1.2rem;
      color: var(--ink, #20302a);
      font-size: 0.88rem;
      line-height: 1.8;
    }
    .ai-coach-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding-top: 0.9rem;
      border-top: 1px solid #f0e4c8;
    }
    .provider-pill { background: #e8f4e8; color: #2d6a2d; }
    .fallback-pill { background: #fdf3e0; color: #8a5a00; }
    @media (max-width: 680px) {
      .ai-coach-inner { padding: 1.1rem; }
      .ai-coach-header { flex-wrap: wrap; }
      .ai-coach-refresh { margin-left: 0; }
    }

    .daily-brief {
      margin-bottom: 1.25rem;
      border: 1px solid #e0e7e0;
      border-radius: 16px;
      background: linear-gradient(135deg, #f7fdf7 0%, #f0f8f0 100%);
      box-shadow: 0 8px 24px rgba(46, 125, 50, 0.06);
    }
    .brief-empty {
      border-color: rgba(222, 230, 222, 0.9);
      background: linear-gradient(135deg, #fff 0%, #fbfdf9 100%);
    }
    .brief-header {
      display: flex; align-items: flex-start; justify-content: space-between;
      padding: 1.25rem 1.5rem; border-bottom: 1px solid #e8f0e8;
      gap: 1rem;
    }
    .brief-header p.eyebrow { margin: 0 0 0.25rem; font-size: 0.75rem; font-weight: 600; color: #2e7d32; text-transform: uppercase; letter-spacing: 0.5px; }
    .brief-header h2 { margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--ink, #1a1a1a); line-height: 1.4; }
    .brief-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; padding: 1.25rem 1.5rem; }
    .brief-section { background: var(--surface, #fff); border-radius: 12px; padding: 1rem; border: 1px solid #e8f0e8; }
    .brief-section h3 { margin: 0 0 0.5rem; font-size: 0.85rem; font-weight: 600; color: #2e7d32; text-transform: uppercase; letter-spacing: 0.5px; }
    .brief-text { margin: 0; font-size: 0.88rem; line-height: 1.6; color: var(--ink, #20302a); white-space: pre-wrap; }
    .brief-actions { padding: 0 1.5rem 1.25rem; border-top: 1px solid #e8f0e8; margin-top: 0.5rem; }
    .brief-actions h3 { margin: 1rem 0 0.5rem; font-size: 0.85rem; font-weight: 600; color: #2e7d32; text-transform: uppercase; letter-spacing: 0.5px; }
    .action-list { margin: 0; padding-left: 1.2rem; font-size: 0.88rem; line-height: 1.8; color: var(--ink, #20302a); }
    .brief-empty .brief-inner { padding: 2rem 1.5rem; text-align: center; }
    .brief-empty .brief-inner p { margin: 0 0 1rem; color: var(--muted, #666); }

    @media (max-width: 680px) {
      .ai-coach-inner { padding: 1.1rem; }
      .ai-coach-header { flex-wrap: wrap; }
      .ai-coach-refresh { margin-left: 0; }
      .brief-header { flex-direction: column; align-items: stretch; }
      .brief-header button { width: 100%; }
      .brief-grid { grid-template-columns: 1fr; padding: 1rem; }
    }
  `],
})
export class DashboardPage implements OnInit {
  private readonly learning = inject(LearningService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly quickTaskForm = this.fb.group({
    goalId: ['', Validators.required],
    title: ['', [Validators.required, Validators.maxLength(160)]],
    priority: ['MEDIUM' as TaskPriority, Validators.required],
  });
  dashboard: Dashboard | null = this.learning.cachedDashboard();
  dailyBrief: DailyBrief | null = this.learning.cachedDailyBrief();
  loading = this.dashboard === null;
  refreshing = false;
  error = '';
  briefError = '';
  private briefGenerationFailed = false;
  recError = '';
  generatingRec = false;
  savingQuickTask = false;
  generatingQuickPlan = false;
  quickTodoError = '';
  quickTodoStatus = '';
  loadingBrief = this.dailyBrief === null;
  readonly today = new Date();

  get progress(): number {
    const total = (this.dashboard?.completedTasks ?? 0) + (this.dashboard?.remainingTasks ?? 0);
    return total ? (this.dashboard?.completedTasks ?? 0) / total : 0;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = this.dashboard === null;
    this.refreshing = true;
    this.error = '';
    this.learning.dashboard().pipe(
      timeout({ first: DASHBOARD_REQUEST_TIMEOUT_MS }),
    ).subscribe({
      next: (dashboard) => {
        this.dashboard = dashboard;
        const selectedGoalId = this.quickTaskForm.controls.goalId.value;
        if (!dashboard.activeGoals.some((goal) => goal.id === selectedGoalId)) {
          this.quickTaskForm.controls.goalId.setValue(dashboard.activeGoals[0]?.id ?? '');
        }
      },
      error: (error: unknown) => {
        this.error = this.getRequestError(
          error,
          'Your dashboard could not be loaded. Check your connection and retry.',
        );
        this.loading = false;
        this.refreshing = false;
      },
      complete: () => {
        this.loading = false;
        this.refreshing = false;
      },
    });
    this.loadDailyBrief();
  }

  loadDailyBrief(): void {
    this.loadingBrief = true;
    this.briefError = '';
    this.briefGenerationFailed = false;
    this.learning.dailyBrief().pipe(
      timeout({ first: DASHBOARD_REQUEST_TIMEOUT_MS }),
    ).subscribe({
      next: (brief) => { this.dailyBrief = brief; },
      error: (error: unknown) => {
        this.briefError = this.getRequestError(
          error,
          'Your daily brief could not be loaded. Check your connection and retry.',
        );
        this.loadingBrief = false;
      },
      complete: () => { this.loadingBrief = false; },
    });
  }

  refreshDailyBrief(): void {
    this.loadingBrief = true;
    this.briefError = '';
    this.briefGenerationFailed = false;
    this.learning.refreshDailyBrief().pipe(
      timeout({ first: AI_REQUEST_TIMEOUT_MS }),
    ).subscribe({
      next: (brief) => {
        this.dailyBrief = brief;
        this.briefGenerationFailed = false;
      },
      error: (error: unknown) => {
        this.briefError = this.getRequestError(
          error,
          'Your daily brief could not be generated. Please retry.',
        );
        this.briefGenerationFailed = true;
        this.loadingBrief = false;
      },
      complete: () => { this.loadingBrief = false; }
    });
  }

  retryDailyBrief(): void {
    if (this.briefGenerationFailed) {
      this.refreshDailyBrief();
    } else {
      this.loadDailyBrief();
    }
  }

  toggleTask(change: { id: string; completed: boolean }): void {
    if (!this.dashboard) return;
    const updateTask = (task: StudyTask): StudyTask =>
      task.id === change.id
        ? { ...task, completed: change.completed, completedAt: change.completed ? new Date().toISOString() : null }
        : task;
    const prev = this.dashboard;
    this.dashboard = {
      ...prev,
      completedTasks: prev.completedTasks + (change.completed ? 1 : -1),
      remainingTasks: prev.remainingTasks + (change.completed ? -1 : 1),
      tasksDueToday: prev.tasksDueToday.map(updateTask),
      upcomingTasks: prev.upcomingTasks.map(updateTask),
      recentActivity: prev.recentActivity.map(updateTask),
    };
    this.learning.setTaskCompletion(change.id, change.completed).subscribe({
      error: (error: HttpErrorResponse) => {
        this.dashboard = prev;
        this.error = error.error?.detail ?? 'The task could not be updated.';
      },
    });
  }

  quickAddTask(): void {
    if (this.quickTaskForm.invalid || this.savingQuickTask || !this.dashboard) return;
    const { goalId, title, priority } = this.quickTaskForm.getRawValue();
    if (!goalId || !title.trim()) return;
    this.savingQuickTask = true;
    this.quickTodoError = '';
    this.quickTodoStatus = '';
    const request: CreateTaskRequest = {
      title: title.trim(),
      description: '',
      taskType: 'STUDY',
      estimatedMinutes: 25,
      dueDate: this.localDate(new Date()),
      priority,
      aiGenerated: false,
    };
    this.learning.createTask(goalId, request).subscribe({
      next: (task) => {
        if (this.dashboard) {
          this.dashboard = {
            ...this.dashboard,
            remainingTasks: this.dashboard.remainingTasks + 1,
            tasksDueToday: this.sortTasks([...this.dashboard.tasksDueToday, task]),
          };
        }
        this.quickTaskForm.reset({ goalId, title: '', priority: 'MEDIUM' });
        this.quickTodoStatus = 'Todo added to Today’s Focus.';
      },
      error: (error: unknown) => {
        this.quickTodoError = this.getRequestError(error, 'The todo could not be added. Please retry.');
        this.savingQuickTask = false;
      },
      complete: () => { this.savingQuickTask = false; },
    });
  }

  generateQuickPlan(): void {
    const goalId = this.quickTaskForm.controls.goalId.value;
    if (!goalId || this.generatingQuickPlan) return;
    this.generatingQuickPlan = true;
    this.quickTodoError = '';
    this.quickTodoStatus = '';
    this.learning.smartGenerateTasks(goalId, { maxTasks: 4 }).pipe(
      timeout({ first: AI_REQUEST_TIMEOUT_MS }),
    ).subscribe({
      next: (tasks) => {
        this.quickTodoStatus = `${tasks.length} Smart Todo${tasks.length === 1 ? '' : 's'} added to your plan.`;
        this.load();
      },
      error: (error: unknown) => {
        this.quickTodoError = this.getRequestError(error, 'Smart Todos could not be generated. Please retry.');
        this.generatingQuickPlan = false;
      },
      complete: () => { this.generatingQuickPlan = false; },
    });
  }

  updateTaskPriority(change: { id: string; priority: TaskPriority }): void {
    if (!this.dashboard) return;
    const task = [
      ...this.dashboard.tasksDueToday,
      ...this.dashboard.upcomingTasks,
      ...this.dashboard.recentActivity,
    ].find((item) => item.id === change.id);
    if (!task || (task.priority ?? 'MEDIUM') === change.priority) return;
    const previous = this.dashboard;
    const replacePriority = (items: StudyTask[]): StudyTask[] =>
      items.map((item) => item.id === change.id ? { ...item, priority: change.priority } : item);
    this.dashboard = {
      ...previous,
      tasksDueToday: this.sortTasks(replacePriority(previous.tasksDueToday)),
      upcomingTasks: this.sortTasks(replacePriority(previous.upcomingTasks)),
      recentActivity: replacePriority(previous.recentActivity),
    };
    const request: UpdateTaskRequest = {
      title: task.title,
      description: task.description ?? '',
      taskType: task.taskType,
      estimatedMinutes: task.estimatedMinutes,
      dueDate: task.dueDate,
      priority: change.priority,
      aiGenerated: task.aiGenerated ?? false,
    };
    this.learning.updateTask(task.id, request).subscribe({
      next: (updatedTask) => {
        if (!this.dashboard) return;
        const replaceUpdated = (items: StudyTask[]): StudyTask[] =>
          items.map((item) => item.id === updatedTask.id ? updatedTask : item);
        this.dashboard = {
          ...this.dashboard,
          tasksDueToday: this.sortTasks(replaceUpdated(this.dashboard.tasksDueToday)),
          upcomingTasks: this.sortTasks(replaceUpdated(this.dashboard.upcomingTasks)),
          recentActivity: replaceUpdated(this.dashboard.recentActivity),
        };
      },
      error: (error: HttpErrorResponse) => {
        this.dashboard = previous;
        this.error = error.error?.detail ?? 'The task priority could not be updated.';
      },
    });
  }

  refreshRecommendation(): void {
    if (this.generatingRec) return;
    this.generatingRec = true;
    this.recError = '';
    this.learning.generateRecommendation().pipe(
      timeout({ first: AI_REQUEST_TIMEOUT_MS }),
    ).subscribe({
      next: (rec: AiRecommendation) => {
        if (this.dashboard) {
          this.dashboard = { ...this.dashboard, aiRecommendation: rec };
        }
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 204) {
          this.recError = 'No recommendation available yet. Add a learning goal to get started.';
        } else {
          this.recError = this.getRequestError(
            error,
            'The recommendation could not be generated. Please try again.',
          );
        }
        this.generatingRec = false;
      },
      complete: () => { this.generatingRec = false; },
    });
  }

  private getRequestError(error: unknown, fallback: string): string {
    if (error instanceof TimeoutError) {
      return 'This is taking longer than expected. Check your connection and retry.';
    }
    if (error instanceof HttpErrorResponse) {
      return error.error?.detail ?? fallback;
    }
    return fallback;
  }

  private sortTasks(tasks: StudyTask[]): StudyTask[] {
    const priorityRank: Record<TaskPriority, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    return [...tasks].sort((a, b) =>
      priorityRank[a.priority ?? 'MEDIUM'] - priorityRank[b.priority ?? 'MEDIUM']
      || (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31')
      || a.createdAt.localeCompare(b.createdAt),
    );
  }

  private localDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
