import { environment } from '../../../../environments/environment';

export interface ApiDocCodeSample {
    label: string;
    language: string;
    code: string;
}

export interface ApiDocEndpointField {
    name: string;
    type: string;
    required?: boolean;
    description: string;
}

export interface ApiDocEndpoint {
    id: string;
    title: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    path: string;
    summary: string;
    description: string;
    auth: string;
    headers?: ApiDocEndpointField[];
    queryParams?: ApiDocEndpointField[];
    bodyFields?: ApiDocEndpointField[];
    notes?: string[];
    responseExample: string;
    samples: ApiDocCodeSample[];
}

export interface ApiDocSection {
    id: string;
    eyebrow: string;
    title: string;
    description: string;
    endpoints: ApiDocEndpoint[];
}

/** The partner API lives under /partner on the same API the FoodBot apps use. */
export const API_DOCS_BASE_URL = `${environment.apiUrl}/partner`;

/** What differs between a test key and a live key. Shown on the integrations page. */
export const API_ENVIRONMENTS = {
    test: {
        label: 'Test',
        keyPrefix: 'fb_test_',
        requestsPerMinute: 60,
        recipes: 'The first 20 recipes',
        purpose: 'Building and trying things out. Safe to share inside your team.'
    },
    live: {
        label: 'Live',
        keyPrefix: 'fb_live_',
        requestsPerMinute: 600,
        recipes: 'The whole recipe library',
        purpose: 'Your production systems. Keep it on your server and out of browser code.'
    }
} as const;

export const API_DOCS_HIGHLIGHTS = [
    {
        title: 'Test and live keys',
        description: 'Build against a test key, then switch to a live key. The address and the responses are the same; only the key changes.'
    },
    {
        title: 'One response shape',
        description: 'Every endpoint answers with success, data and meta. Failures add an errors list you can show or log.'
    },
    {
        title: 'Read-only and safe',
        description: 'The partner API reads recipes and the glossary and works out nutrition targets. It never touches a FoodBot user account.'
    }
];

export const API_DOCS_AUTH_STEPS = [
    'Log in to FoodBot and open the Integrations page.',
    'Confirm the six-digit code we send to your account email.',
    'Create a test key and send it in the X-API-Key header from your server.',
    'When you are ready to launch, create a live key the same way.'
];

export const API_DOCS_ERRORS = [
    { code: '400', title: 'Bad Request', description: 'A parameter or body value is missing or outside the allowed range.' },
    { code: '401', title: 'Unauthorized', description: 'The API key is missing, wrong or has been revoked.' },
    { code: '404', title: 'Not Found', description: 'The recipe or resource does not exist.' },
    { code: '429', title: 'Rate Limited', description: 'The key has used its requests for this minute. The Retry-After header says when to try again.' },
    { code: '503', title: 'Service Unavailable', description: 'FoodBot is briefly unavailable. Wait a few seconds and retry.' },
    { code: '500', title: 'Server Error', description: 'Something failed on our side. Every response has an X-Trace-Id header, and error bodies include the same value as traceId. Send it to api@foodbot.ng so we can find the request.' }
];

const KEY_HEADER: ApiDocEndpointField[] = [
    { name: 'X-API-Key', type: 'string', required: true, description: 'Your FoodBot API key. Starts with fb_test_ or fb_live_.' }
];

/** The same request in four languages. */
function samples(method: 'GET' | 'POST', path: string, body?: Record<string, unknown>): ApiDocCodeSample[] {
    const url = `${API_DOCS_BASE_URL}${path}`;
    const json = body ? JSON.stringify(body, null, 2) : null;

    return [
        {
            label: 'cURL',
            language: 'bash',
            code: json
                ? `curl --request ${method} '${url}' \\\n  --header 'X-API-Key: YOUR_API_KEY' \\\n  --header 'Content-Type: application/json' \\\n  --data '${JSON.stringify(body)}'`
                : `curl '${url}' \\\n  --header 'X-API-Key: YOUR_API_KEY'`
        },
        {
            label: 'JavaScript',
            language: 'javascript',
            code: json
                ? `const response = await fetch('${url}', {\n  method: '${method}',\n  headers: {\n    'X-API-Key': process.env.FOODBOT_API_KEY,\n    'Content-Type': 'application/json'\n  },\n  body: JSON.stringify(${json.replace(/\n/g, '\n  ')})\n});\n\nconst payload = await response.json();`
                : `const response = await fetch('${url}', {\n  headers: { 'X-API-Key': process.env.FOODBOT_API_KEY }\n});\n\nconst payload = await response.json();`
        },
        {
            label: 'Python',
            language: 'python',
            code: json
                ? `import os, requests\n\nresponse = requests.post(\n    '${url}',\n    headers={'X-API-Key': os.environ['FOODBOT_API_KEY']},\n    json=${json.replace(/\n/g, '\n    ').replace(/"/g, "'")}\n)\n\npayload = response.json()`
                : `import os, requests\n\nresponse = requests.get(\n    '${url}',\n    headers={'X-API-Key': os.environ['FOODBOT_API_KEY']}\n)\n\npayload = response.json()`
        },
        {
            label: 'C#',
            language: 'csharp',
            code: body
                ? `using System.Net.Http.Json;\n\nusing var client = new HttpClient();\nclient.DefaultRequestHeaders.Add("X-API-Key", Environment.GetEnvironmentVariable("FOODBOT_API_KEY"));\n\nvar response = await client.PostAsJsonAsync("${url}", new\n{\n${csharpMembers(body)}\n});\n\nvar payload = await response.Content.ReadAsStringAsync();`
                : `using var client = new HttpClient();\nclient.DefaultRequestHeaders.Add("X-API-Key", Environment.GetEnvironmentVariable("FOODBOT_API_KEY"));\n\nvar payload = await client.GetStringAsync("${url}");`
        }
    ];
}

/** The body as C# anonymous-object members, one per line. */
function csharpMembers(body: Record<string, unknown>): string {
    return Object.entries(body)
        .map(([key, value]) => `    ${key} = ${JSON.stringify(value)}`)
        .join(',\n');
}

/** The body every error response uses. These are the messages the API key check really sends. */
export const API_DOCS_ERROR_EXAMPLES: ApiDocCodeSample[] = [
    {
        label: '401',
        language: 'json',
        code: `{
  "success": false,
  "data": null,
  "errors": ["A valid API key is required in the X-API-Key header."]
}`
    },
    {
        label: '429',
        language: 'json',
        code: `{
  "success": false,
  "data": null,
  "errors": ["This key is limited to 60 requests a minute. Try again in 42 seconds."]
}`
    }
];

/** The response headers that report a key's limit, as listed on the integrations page. */
export const API_DOCS_RATE_LIMIT_HEADERS: ApiDocEndpointField[] = [
    { name: 'X-RateLimit-Limit', type: 'number', description: 'Requests this key may make each minute.' },
    { name: 'X-RateLimit-Remaining', type: 'number', description: 'Requests left in the current minute.' },
    { name: 'Retry-After', type: 'number', description: 'Sent with a 429. Seconds until the next minute starts.' },
    { name: 'X-Trace-Id', type: 'string', description: 'Sent with every response. Quote it when you contact us.' }
];

const TARGETS_BODY = { sex: 'female', ageYears: 28, heightCm: 165, weightKg: 60, activityLevel: 'light', goal: 'maintain' };

export const API_DOCS_SECTIONS: ApiDocSection[] = [
    {
        id: 'getting-started',
        eyebrow: 'Start here',
        title: 'Check your key',
        description: 'One call that tells you the key works and which environment it belongs to.',
        endpoints: [
            {
                id: 'ping',
                title: 'Ping',
                method: 'GET',
                path: '/ping',
                summary: 'Confirms the key is valid and reports its environment and limits.',
                description: 'Call this first when you set up an integration, and use it as a health check.',
                auth: 'API key',
                headers: KEY_HEADER,
                notes: ['recipeLimit is 20 for a test key and null (no limit) for a live key.'],
                responseExample: `{
  "success": true,
  "data": {
    "ok": true,
    "environment": "test",
    "keyName": "Acme Fitness (staging)",
    "requestsPerMinute": 60,
    "recipeLimit": 20
  }
}`,
                samples: samples('GET', '/ping')
            }
        ]
    },
    {
        id: 'recipes',
        eyebrow: 'Content',
        title: 'Recipes',
        description: 'Nigerian and African dishes with ingredients, allergens and a step-by-step method.',
        endpoints: [
            {
                id: 'recipes-list',
                title: 'List recipes',
                method: 'GET',
                path: '/recipes?page=1&pageSize=12',
                summary: 'Returns recipes a page at a time.',
                description: 'Use it to fill a recipe feed or carousel. Each item links to the full recipe on FoodBot.',
                auth: 'API key',
                headers: KEY_HEADER,
                queryParams: [
                    { name: 'page', type: 'number', description: 'Page number, starting from 1.' },
                    { name: 'pageSize', type: 'number', description: 'Items per page, from 1 to 50. Defaults to 12.' },
                    { name: 'tags', type: 'string[]', description: 'Repeat to filter by dietary tag, for example tags=Vegetarian.' }
                ],
                notes: [
                    'meta.total is the number of recipes available to your key.',
                    'Many recipes do not have nutrition figures or a photo yet, so imageUrl can be null.'
                ],
                responseExample: `{
  "success": true,
  "data": [
    {
      "id": "0f8c1c0e-6a55-4a43-9a3f-0d7c2a6f6b11",
      "name": "Jollof Rice",
      "slug": "jollof-rice",
      "description": "Traditional Nigerian jollof rice.",
      "cuisine": "Nigerian",
      "difficulty": "medium",
      "dietaryTags": ["Gluten-Free"],
      "allergens": [],
      "prepTimeMin": 15,
      "cookTimeMin": 45,
      "servings": 4,
      "imageUrl": null,
      "url": "https://foodbot.ng/recipes/jollof-rice"
    }
  ],
  "meta": { "page": 1, "pageSize": 12, "total": 20 }
}`,
                samples: samples('GET', '/recipes?page=1&pageSize=12')
            },
            {
                id: 'recipes-search',
                title: 'Search recipes',
                method: 'GET',
                path: '/recipes/search?q=rice&limit=10',
                summary: 'Finds recipes by name, ingredient or keyword.',
                description: 'Use it behind a search box, or to suggest dishes for an ingredient someone has.',
                auth: 'API key',
                headers: KEY_HEADER,
                queryParams: [
                    { name: 'q', type: 'string', required: true, description: 'What to search for.' },
                    { name: 'limit', type: 'number', description: 'How many results to return. Up to 20 with a test key and 50 with a live key.' }
                ],
                responseExample: `{
  "success": true,
  "data": [
    { "id": "…", "name": "Masa", "slug": "masa", "cuisine": "Nigerian", "url": "https://foodbot.ng/recipes/masa" }
  ],
  "meta": { "count": 1 }
}`,
                samples: samples('GET', '/recipes/search?q=rice&limit=10')
            },
            {
                id: 'recipes-detail',
                title: 'Get a recipe',
                method: 'GET',
                path: '/recipes/jollof-rice',
                summary: 'Returns one recipe with its ingredients, method and nutrition.',
                description: 'Use the slug from a list or search result.',
                auth: 'API key',
                headers: KEY_HEADER,
                notes: ['A nutrition value of 0 means the figure has not been added yet, not that the dish has none.'],
                responseExample: `{
  "success": true,
  "data": {
    "id": "0f8c1c0e-6a55-4a43-9a3f-0d7c2a6f6b11",
    "name": "Jollof Rice",
    "slug": "jollof-rice",
    "ingredients": [
      { "name": "Long-grain rice", "quantity": 2, "unit": "cups", "isAllergen": false, "substitutes": [] }
    ],
    "steps": [
      { "order": 1, "instruction": "Blend the tomatoes, pepper and onion.", "durationMin": 5 }
    ],
    "nutrition": { "calories": 0, "proteinG": 0, "carbsG": 0, "fatG": 0 },
    "url": "https://foodbot.ng/recipes/jollof-rice"
  }
}`,
                samples: samples('GET', '/recipes/jollof-rice')
            }
        ]
    },
    {
        id: 'nutrition',
        eyebrow: 'Tools',
        title: 'Nutrition',
        description: 'The calculator and glossary behind FoodBot onboarding and learning.',
        endpoints: [
            {
                id: 'nutrition-targets',
                title: 'Calculate daily targets',
                method: 'POST',
                path: '/nutrition/targets',
                summary: 'Works out daily calories and macros from a person\'s details.',
                description: 'The same calculation FoodBot uses when someone signs up. Nothing you send is stored.',
                auth: 'API key',
                headers: KEY_HEADER,
                bodyFields: [
                    { name: 'sex', type: 'string', required: true, description: 'male or female.' },
                    { name: 'ageYears', type: 'number', required: true, description: 'From 13 to 100.' },
                    { name: 'heightCm', type: 'number', required: true, description: 'From 100 to 250.' },
                    { name: 'weightKg', type: 'number', required: true, description: 'From 30 to 300.' },
                    { name: 'activityLevel', type: 'string', required: true, description: 'sedentary, light, moderate or very_active.' },
                    { name: 'goal', type: 'string', required: true, description: 'lose, maintain or gain.' }
                ],
                notes: [
                    'bmr is energy used at rest and tdee is energy used in a typical day, both in kcal.',
                    'An estimate for healthy adults. It is not medical advice.'
                ],
                responseExample: `{
  "success": true,
  "data": {
    "calories": 1830,
    "proteinG": 110,
    "carbsG": 224,
    "fatG": 55,
    "bmr": 1330,
    "tdee": 1829
  }
}`,
                samples: samples('POST', '/nutrition/targets', TARGETS_BODY)
            },
            {
                id: 'glossary',
                title: 'Get the glossary',
                method: 'GET',
                path: '/glossary',
                summary: 'Returns plain-English definitions of common nutrition terms.',
                description: 'Use it for tooltips or a learning section in your own product.',
                auth: 'API key',
                headers: KEY_HEADER,
                responseExample: `{
  "success": true,
  "data": [
    {
      "id": "…",
      "term": "Macronutrients",
      "slug": "macronutrients",
      "definition": "The three nutrients your body needs in large amounts: protein, carbohydrate and fat."
    }
  ]
}`,
                samples: samples('GET', '/glossary')
            }
        ]
    }
];
