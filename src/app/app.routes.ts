import { Routes } from '@angular/router';
import { onboardingGuard } from './core/guards/onboarding.guard';
import { authGuard } from './core/guards/auth.guard';
import { fallbackRouteGuard } from './core/guards/fallback-route.guard';

// The landing page is lazy too: it is prerendered, so its HTML shows before this chunk arrives.
const loadHomePage = () => import('./features/home/pages/home-page/home-page.component').then(m => m.HomePageComponent);

export const routes: Routes = [
    { path: '', loadComponent: loadHomePage, canActivate: [onboardingGuard] },
    {
        path: 'onboarding',
        loadComponent: () => import('./features/auth/pages/onboarding/onboarding-page.component').then(m => m.OnboardingPageComponent),
        canActivate: [authGuard, onboardingGuard]
    },
    { path: 'auth', loadChildren: () => import('./features/auth/auth.module').then(m => m.AuthModule) },
    {
        path: 'meal-planner',
        loadChildren: () => import('./features/meal-planner/meal-planner.module').then(m => m.MealPlannerModule),
        canActivate: [authGuard, onboardingGuard],
        data: { preload: true, preloadAfterAuth: true }
    },
    { path: 'recipes', loadComponent: () => import('./features/recipes/components/recipe-list/recipe-list.component').then(m => m.RecipeListComponent) },
    { path: 'recipes/:slug', loadComponent: () => import('./features/recipes/pages/recipe-detail/recipe-detail.component').then(m => m.RecipeDetailComponent) },
    { path: 'recipe-chat', loadComponent: () => import('./features/recipe-chat/pages/recipe-chat-page/recipe-chat-page.component').then(m => m.RecipeChatPageComponent), canActivate: [authGuard, onboardingGuard], data: { preload: true, preloadAfterAuth: true } },
    { path: 'pricing', loadChildren: () => import('./features/pricing/pricing.module').then(m => m.PricingModule) },
    {
        path: 'nutrition',
        loadChildren: () => import('./features/nutrition/nutrition.module').then(m => m.NutritionModule),
        canActivate: [authGuard, onboardingGuard],
        data: { preload: true, preloadAfterAuth: true }
    },
    {
        path: 'dashboard',
        loadChildren: () => import('./features/dashboard/dashboard.module').then(m => m.DashboardModule),
        canActivate: [authGuard, onboardingGuard],
        data: { preload: true, preloadAfterAuth: true }
    },
    {
        path: 'profile',
        loadChildren: () => import('./features/profile/profile.module').then(m => m.ProfileModule),
        canActivate: [authGuard, onboardingGuard],
        data: { preload: true, preloadAfterAuth: true }
    },
    {
        path: 'pantry',
        loadComponent: () => import('./features/pantry/pages/pantry-page/pantry-page.component').then(m => m.PantryPageComponent),
        canActivate: [authGuard, onboardingGuard]
    },
    {
        path: 'coach',
        loadComponent: () => import('./features/coach/pages/coach-page/coach-page.component').then(m => m.CoachPageComponent),
        canActivate: [authGuard, onboardingGuard]
    },
    {
        path: 'shopping-list',
        loadChildren: () => import('./features/shopping-list/shopping-list.module').then(m => m.ShoppingListModule),
        canActivate: [authGuard, onboardingGuard],
        data: { preload: true, preloadAfterAuth: true }
    },
    { path: 'learn/courses', loadComponent: () => import('./features/learn/pages/course-list/course-list.component').then(m => m.CourseListComponent), canActivate: [authGuard, onboardingGuard] },
    { path: 'learn/courses/:slug', loadComponent: () => import('./features/learn/pages/course-detail/course-detail.component').then(m => m.CourseDetailComponent), canActivate: [authGuard, onboardingGuard] },
    { path: 'learn/lessons/:slug', loadComponent: () => import('./features/learn/pages/lesson-detail/lesson-detail.component').then(m => m.LessonDetailComponent), canActivate: [authGuard, onboardingGuard] },
    { path: 'learn', loadComponent: () => import('./features/learn/pages/glossary-page/glossary-page.component').then(m => m.GlossaryPageComponent) },
    { path: 'integrations', loadComponent: () => import('./features/developers/pages/integrations-page/integrations-page.component').then(m => m.IntegrationsPageComponent) },
    { path: 'embed/calculator', loadComponent: () => import('./features/embed/pages/calculator-embed.component').then(m => m.CalculatorEmbedComponent) },
    { path: 'embed/recipe/:slug', loadComponent: () => import('./features/embed/pages/recipe-embed.component').then(m => m.RecipeEmbedComponent) },
    { path: 'api-docs', loadComponent: () => import('./features/developers/pages/api-docs-page/api-docs-page.component').then(m => m.ApiDocsPageComponent) },
    { path: 'about', loadComponent: () => import('./features/corporate/pages/about-page/about-page.component').then(m => m.AboutPageComponent) },
    { path: 'contact', loadComponent: () => import('./features/corporate/pages/contact-page/contact-page.component').then(m => m.ContactPageComponent) },
    // Careers had no open roles; old links land on the about page.
    { path: 'careers', redirectTo: 'about', pathMatch: 'full' },
    { path: 'help', loadComponent: () => import('./features/corporate/pages/help-center/help-center.component').then(m => m.HelpCenterComponent) },
    { path: 'delete-account', loadComponent: () => import('./features/corporate/pages/delete-account/delete-account-page.component').then(m => m.DeleteAccountPageComponent) },
    { path: 'legal', loadComponent: () => import('./features/corporate/pages/legal-page/legal-page.component').then(m => m.LegalPageComponent) },
    { path: 'privacy-policy', loadComponent: () => import('./features/corporate/pages/legal-page/legal-page.component').then(m => m.LegalPageComponent) },
    { path: 'terms-of-service', loadComponent: () => import('./features/corporate/pages/legal-page/legal-page.component').then(m => m.LegalPageComponent) },
    { path: '**', canActivate: [fallbackRouteGuard], loadComponent: loadHomePage }
];
