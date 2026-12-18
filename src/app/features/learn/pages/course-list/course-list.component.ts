import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LearningHubService } from '../../../../core/services/learning-hub.service';

@Component({
    selector: 'app-course-list',
    imports: [CommonModule, RouterLink],
    template: `
    <div class="app-page">
      <div class="app-page__inner">
        <header class="page__header">
          <h1 class="type-heading">Courses</h1>
          <p class="type-body" style="margin-top: 0.5rem;">Short courses on nutrition and healthy habits.</p>
        </header>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <article *ngFor="let course of learningService.courses()" class="card" style="display: flex; flex-direction: column; gap: 0.75rem;">
            <span class="tag" [class.tag-green]="course.tierRequired === 'Pro'" style="width: fit-content;">{{ course.tierRequired }}</span>
            <h2 class="type-title">{{ course.title }}</h2>
            <p class="type-body-s" style="flex-grow: 1;">{{ course.description }}</p>

            <div style="display: flex; justify-content: space-between; align-items: center;">
              <span class="type-body-s">{{ course.lessonCount }} lessons</span>
              <span class="type-body-s" style="font-weight: 600; color: var(--ink-primary);">
                {{ (course.completedCount / course.lessonCount * 100) | number:'1.0-0' }}%
              </span>
            </div>
            <div class="dashboard-progress-track" role="progressbar" [attr.aria-valuenow]="(course.completedCount / course.lessonCount * 100) | number:'1.0-0'" aria-valuemin="0" aria-valuemax="100">
              <div class="dashboard-progress-fill" [style.width.%]="(course.completedCount / course.lessonCount * 100)"></div>
            </div>
            <a [routerLink]="['/learn/courses', course.slug]" class="btn-outline btn-sm" style="width: fit-content; margin-top: 0.5rem;">
              {{ course.completedCount > 0 ? 'Continue' : 'Start course' }}
            </a>
          </article>
        </div>

        <div *ngIf="learningService.courses().length === 0" class="card" style="text-align: center; padding: 3rem;">
          <h2 class="type-title">No courses yet</h2>
          <p class="type-body-s" style="margin-top: 0.25rem;">The first nutrition courses are on their way.</p>
        </div>
      </div>
    </div>
  `
})
export class CourseListComponent implements OnInit {
  constructor(public learningService: LearningHubService) { }

  ngOnInit() {
    this.learningService.fetchCourses();
  }
}
