import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LearningHubService } from '../../../../core/services/learning-hub.service';

@Component({
    selector: 'app-course-detail',
    imports: [CommonModule, RouterLink],
    template: `
    <div class="app-page">
      <div class="app-page__inner" style="max-width: 48rem;">
        <a routerLink="/learn/courses" class="btn-ghost" style="padding-left: 0; margin-bottom: 1.5rem;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          All courses
        </a>

        <div *ngIf="learningService.currentCourse() as course">
          <header style="margin-bottom: 2rem;">
            <p class="type-body-s">{{ course.lessons?.length || 0 }} lessons</p>
            <h1 class="type-heading" style="margin-top: 0.25rem;">{{ course.title }}</h1>
            <p class="type-body" style="margin-top: 0.75rem;">{{ course.description }}</p>
          </header>

          <ol class="card" style="padding: 0; list-style: none; margin: 0;">
            <li *ngFor="let lesson of course.lessons; let i = index; let last = last"
                style="padding: 1rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem;"
                [style.border-bottom]="last ? '0' : '1px solid var(--border-subtle)'">
              <div class="flex items-center gap-4">
                <span [style.background]="lesson.isCompleted ? 'var(--accent)' : 'var(--surface-subtle)'"
                      [style.color]="lesson.isCompleted ? 'var(--on-accent)' : 'var(--ink-secondary)'"
                      style="width: 2rem; height: 2rem; border-radius: var(--radius); display: flex; align-items: center; justify-content: center; font-size: 0.875rem; font-weight: 600; flex-shrink: 0;">
                  <span *ngIf="!lesson.isCompleted">{{ i + 1 }}</span>
                  <svg *ngIf="lesson.isCompleted" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-label="Completed"><path d="M20 6 9 17l-5-5"/></svg>
                </span>
                <div>
                  <h2 class="type-title" style="font-size: 1rem;">{{ lesson.title }}</h2>
                  <p class="type-body-s">{{ lesson.durationMinutes }} min read</p>
                </div>
              </div>
              <a [routerLink]="['/learn/lessons', lesson.slug]" class="btn-sm" [class.btn-outline]="lesson.isCompleted" [class.btn-dark]="!lesson.isCompleted">
                {{ lesson.isCompleted ? 'Review' : 'Start' }}
              </a>
            </li>
          </ol>
        </div>
      </div>
    </div>
  `
})
export class CourseDetailComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  constructor(
    private route: ActivatedRoute,
    public learningService: LearningHubService
  ) { }

  ngOnInit() {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.learningService.getCourseDetails(params['slug']);
    });
  }
}
