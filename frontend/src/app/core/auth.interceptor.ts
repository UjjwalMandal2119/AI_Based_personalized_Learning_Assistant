import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { LearningService } from './learning.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const learningService = inject(LearningService);
  const router = inject(Router);
  const token = authService.token();
  const authRequest = /\/api\/auth\/(?:login|register)\/?$/.test(request.url.split(/[?#]/, 1)[0]);

  return next(token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401 && !authRequest) {
          learningService.clearDashboardCache();
          authService.logout();
          void router.navigateByUrl('/login');
        }
        return throwError(() => error);
      }),
    );
};
