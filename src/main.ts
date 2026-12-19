import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { initErrorReporting } from './app/core/observability/error-reporting';

// Does nothing unless a Sentry DSN is configured; then it loads the SDK lazily.
void initErrorReporting();

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));
