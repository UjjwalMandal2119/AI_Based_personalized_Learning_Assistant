import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { tap } from 'rxjs';
import {
  AiRecommendation,
  CoachAction,
  CoachConversation,
  CoachConversationDetail,
  CoachModeInfo,
  CoachRequest,
  CoachResponse,
  CreateTaskRequest,
  DailyBrief,
  Dashboard,
  GoalRequest,
  LearningGoal,
  LearningLesson,
  StudyTask,
  UpdateTaskRequest
} from './models';

@Injectable({ providedIn: 'root' })
export class LearningService {
  private readonly apiUrl = environment.apiUrl;
  private readonly auth = inject(AuthService);
  private cacheSessionToken: string | null = null;
  private cacheVersion = 0;
  private dashboardCache: { sessionToken: string; value: Dashboard } | null = null;
  private dailyBriefCache: { sessionToken: string; value: DailyBrief | null } | null = null;

  constructor(private readonly http: HttpClient) {}

  cachedDashboard(): Dashboard | null {
    const sessionToken = this.currentSessionToken();
    return sessionToken && this.dashboardCache?.sessionToken === sessionToken
      ? this.dashboardCache.value
      : null;
  }

  cachedDailyBrief(): DailyBrief | null {
    const sessionToken = this.currentSessionToken();
    return sessionToken && this.dailyBriefCache?.sessionToken === sessionToken
      ? this.dailyBriefCache.value
      : null;
  }

  clearDashboardCache(): void {
    this.dashboardCache = null;
    this.dailyBriefCache = null;
    this.cacheVersion++;
  }

  dashboard() {
    const context = this.captureCacheContext();
    return this.http.get<Dashboard>(`${this.apiUrl}/dashboard`).pipe(
      tap((value) => {
        if (context.sessionToken && this.isCurrentCacheContext(context)) {
          this.dashboardCache = { sessionToken: context.sessionToken, value };
        }
      }),
    );
  }

  createGoal(request: GoalRequest) {
    return this.http.post<LearningGoal>(`${this.apiUrl}/learning-goals`, request)
      .pipe(tap(() => this.clearDashboardCache()));
  }

  getGoal(id: string) {
    return this.http.get<LearningGoal>(`${this.apiUrl}/learning-goals/${id}`);
  }

  updateGoal(id: string, request: GoalRequest) {
    return this.http.put<LearningGoal>(`${this.apiUrl}/learning-goals/${id}`, request)
      .pipe(tap(() => this.clearDashboardCache()));
  }

  deleteGoal(id: string) {
    return this.http.delete<void>(`${this.apiUrl}/learning-goals/${id}`)
      .pipe(tap(() => this.clearDashboardCache()));
  }

  tasks(goalId: string) {
    return this.http.get<StudyTask[]>(`${this.apiUrl}/learning-goals/${goalId}/tasks`);
  }

  createTask(goalId: string, request: CreateTaskRequest) {
    return this.http.post<StudyTask>(`${this.apiUrl}/learning-goals/${goalId}/tasks`, request)
      .pipe(tap(() => this.clearDashboardCache()));
  }

  updateTask(taskId: string, request: UpdateTaskRequest) {
    return this.http.patch<StudyTask>(`${this.apiUrl}/tasks/${taskId}`, request)
      .pipe(tap(() => this.clearDashboardCache()));
  }

  smartGenerateTasks(goalId: string, payload?: { focusNote?: string; maxTasks?: number }) {
    return this.http.post<StudyTask[]>(
      `${this.apiUrl}/learning-goals/${goalId}/tasks/smart-generate`,
      payload ?? {},
    ).pipe(tap(() => this.clearDashboardCache()));
  }

  setTaskCompletion(taskId: string, completed: boolean) {
    return this.http.patch<StudyTask>(`${this.apiUrl}/tasks/${taskId}/completion`, { completed })
      .pipe(tap(() => this.clearDashboardCache()));
  }

  generateLesson(goalId: string) {
    return this.http.post<LearningLesson>(`${this.apiUrl}/learning-goals/${goalId}/lessons/generate`, {});
  }

  lessons(goalId: string) {
    return this.http.get<LearningLesson[]>(`${this.apiUrl}/learning-goals/${goalId}/lessons`);
  }

  lesson(id: string) {
    return this.http.get<LearningLesson>(`${this.apiUrl}/lessons/${id}`);
  }

  getRecommendation() {
    return this.http.get<AiRecommendation>(`${this.apiUrl}/ai/recommendations`);
  }

  generateRecommendation() {
    const context = this.captureCacheContext();
    return this.http.post<AiRecommendation>(`${this.apiUrl}/ai/recommendations/generate`, {}).pipe(
      tap((value) => {
        if (
          value &&
          context.sessionToken &&
          this.isCurrentCacheContext(context) &&
          this.dashboardCache?.sessionToken === context.sessionToken
        ) {
          this.dashboardCache = {
            sessionToken: context.sessionToken,
            value: { ...this.dashboardCache.value, aiRecommendation: value },
          };
        }
      }),
    );
  }

  // AI Coach
  coachModes() {
    return this.http.get<CoachModeInfo[]>(`${this.apiUrl}/ai/coach/modes`);
  }

  coachRespond(request: CoachRequest) {
    return this.http.post<CoachResponse>(`${this.apiUrl}/ai/coach/respond`, request);
  }

  coachConversations() {
    return this.http.get<CoachConversation[]>(`${this.apiUrl}/ai/coach/conversations`);
  }

  coachConversation(id: string) {
    return this.http.get<CoachConversationDetail>(`${this.apiUrl}/ai/coach/conversations/${id}`);
  }

  coachCreateConversation(request: CoachRequest) {
    return this.http.post<CoachConversationDetail>(`${this.apiUrl}/ai/coach/conversations`, request);
  }

  coachDeleteConversation(id: string) {
    return this.http.delete<void>(`${this.apiUrl}/ai/coach/conversations/${id}`);
  }

  // Daily Brief
  dailyBrief() {
    const context = this.captureCacheContext();
    return this.http.get<DailyBrief | null>(`${this.apiUrl}/ai/daily-brief`).pipe(
      tap((value) => this.cacheDailyBrief(value, context)),
    );
  }

  generateDailyBrief() {
    const context = this.captureCacheContext();
    return this.http.post<DailyBrief>(`${this.apiUrl}/ai/daily-brief/generate`, {}).pipe(
      tap((value) => this.cacheDailyBrief(value, context)),
    );
  }

  refreshDailyBrief() {
    const context = this.captureCacheContext();
    return this.http.post<DailyBrief>(`${this.apiUrl}/ai/daily-brief/refresh`, {}).pipe(
      tap((value) => this.cacheDailyBrief(value, context)),
    );
  }

  private captureCacheContext(): { sessionToken: string | null; version: number } {
    return { sessionToken: this.currentSessionToken(), version: this.cacheVersion };
  }

  private isCurrentCacheContext(context: { sessionToken: string | null; version: number }): boolean {
    return context.version === this.cacheVersion &&
      context.sessionToken === this.currentSessionToken();
  }

  private currentSessionToken(): string | null {
    const sessionToken = this.auth.currentUser()?.token ?? null;
    if (sessionToken !== this.cacheSessionToken) {
      this.cacheSessionToken = sessionToken;
      this.clearDashboardCache();
    }
    return sessionToken;
  }

  private cacheDailyBrief(
    value: DailyBrief | null,
    context: { sessionToken: string | null; version: number },
  ): void {
    if (context.sessionToken && this.isCurrentCacheContext(context)) {
      this.dailyBriefCache = { sessionToken: context.sessionToken, value };
    }
  }
}
