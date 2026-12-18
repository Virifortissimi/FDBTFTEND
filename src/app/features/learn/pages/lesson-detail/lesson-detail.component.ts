import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LearningHubService } from '../../../../core/services/learning-hub.service';

@Component({
    selector: 'app-lesson-detail',
    imports: [CommonModule, RouterLink],
    template: `
    <div class="app-page">
      <div class="app-page__inner" style="max-width: 46rem;">
        <a *ngIf="learningService.currentLesson() as lesson" [routerLink]="moduleOverviewLink(lesson)" class="btn-ghost" style="padding-left: 0; margin-bottom: 1.5rem;">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          Course overview
        </a>

        <article *ngIf="learningService.currentLesson() as lesson">
          <p class="type-body-s">Lesson {{ lesson.orderIndex }}</p>
          <h1 class="type-heading" style="margin: 0.25rem 0 1.5rem;">{{ lesson.title }}</h1>

          <div class="type-body" style="white-space: pre-line;">{{ lesson.content }}</div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4" style="margin-top: 2rem;">
            <section class="card" style="background: var(--surface-subtle);">
              <h2 class="type-title" style="font-size: 1rem; margin-bottom: 0.5rem;">Did you know?</h2>
              <p class="type-body-s">{{ lesson.didYouKnow }}</p>
            </section>
            <section class="card" style="background: var(--accent-tint); border-color: var(--green-100);">
              <h2 class="type-title" style="font-size: 1rem; margin-bottom: 0.5rem;">Try this today</h2>
              <p class="type-body-s" style="color: var(--ink-primary);">{{ lesson.tryThisToday }}</p>
            </section>
          </div>

          <div style="margin-top: 2.5rem; padding-top: 1.5rem; border-top: 1px solid var(--border-subtle);">
            <button type="button" (click)="markComplete(lesson.id)" [disabled]="completing || lesson.isCompleted" class="btn-green">
              <span *ngIf="completing" class="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
              {{ lesson.isCompleted ? 'Lesson completed' : 'Mark as complete' }}
            </button>
          </div>
        </article>
      </div>
    </div>
  `,
    styles: [`
    @keyframes spin { to { transform: rotate(360deg); } }
    .animate-spin { animation: spin 0.6s linear infinite; }
  `]
})
export class LessonDetailComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  completing = false;

  constructor(
    private route: ActivatedRoute,
    public learningService: LearningHubService
  ) { }

  ngOnInit() {
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.learningService.getLesson(params['slug']);
    });
  }

  moduleOverviewLink(lesson: { courseSlug?: string | null }): string[] {
    if (lesson.courseSlug) {
      return ['/learn/courses', lesson.courseSlug];
    }

    const currentCourseSlug = this.learningService.currentCourse()?.slug;
    return currentCourseSlug ? ['/learn/courses', currentCourseSlug] : ['/learn/courses'];
  }

  markComplete(id: string) {
    if (this.learningService.currentLesson()?.isCompleted) return;

    this.completing = true;
    this.learningService.completeLesson(id).subscribe({
      next: () => this.completing = false,
      error: () => this.completing = false
    });
  }
}
