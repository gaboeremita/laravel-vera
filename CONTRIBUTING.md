# Contributing to VERA

## Development Setup

Follow the installation steps in [README.md](./README.md) first. Once the app is running:

```bash
# Run tests
php artisan test --compact

# Run a specific test
php artisan test --compact --filter=TestName

# Watch for frontend changes
npm run dev

# Build frontend for production
npm run build

# Format PHP code
./vendor/bin/pint
```

The [queue worker](./README.md#queue-worker) and Reverb have to run for background work and live updates; `composer run dev` starts both.

CI runs these checks on every pull request:

```bash
vendor/bin/pint --test
php artisan test --compact
npm run lint
npm run typecheck
node --test 'tests/Unit/**/*.test.ts'
npm run build
node --test 'tests/Feature/**/*.test.ts'
```

`npm run dev`, `npm run lint` and `npm run typecheck` first generate `resources/js/ziggy.d.ts`, the types of the Laravel routes, which git ignores. After adding or changing a route, `npm run route-types` updates it.

## Code Conventions

### PHP

- Follow PSR-12 via Laravel Pint (`./vendor/bin/pint`). CI enforces this.
- Use PHP 8 constructor property promotion wherever possible.
- Declare explicit return types and parameter type hints on all methods.
- Prefer PHPDoc blocks over inline comments. Reserve inline comments for genuinely non-obvious logic.
- Use `TitleCase` for Enum keys: `case Anthropic = 'anthropic'`.
- Use curly braces for all control structures, even single-line bodies.

### Naming

- Variables and methods have descriptive names, such as `$isRegisteredForDiscounts`.
- Controller methods follow Laravel's resource naming: `index`, `show`, `store`, `update`, `destroy`.
- Actions (in `app/Actions/`) are single-purpose and named for what they do: `BuildArchiveFile`.
- Builders (in `app/Builders/`) use a fluent interface and end with `build()`.
- Directors (in `app/Directors/`) orchestrate builders; they own the assembly logic.

### Frontend (React)

- ESLint checks the code: `npm run lint`.
- Components live in `resources/js/components/`. Check for an existing one before writing a new one.
- Pages live in `resources/js/pages/`. Each page maps to a route in `app.tsx`.
- Hooks live in `resources/js/hooks/`. They hold the state and API calls that pages and components use.
- The Redux store lives in `resources/js/store/`. `.ai/rules/redux.md` says what belongs in it.
- Use `resources/js/utils/api.ts` for all API calls. It sends the CSRF token and the session cookie.

## Where Code Goes

[ARCHITECTURE.md](./ARCHITECTURE.md#where-code-lives) has the map of the folders. Don't add a folder directly under `app/` without discussing it first.

A controller method reads the request, calls what does the work and returns the response. Everything else has its own place:

| Code that | Goes in |
|---|---|
| Checks the input | A form request in `app/Http/Requests`, or the method itself for a rule or two |
| Loads a record from the address and checks who owns it | `AppServiceProvider::bindRouteRecords()` |
| Refuses a request in a controller | `abort_if()` or `abort_unless()` with a status and a message |
| Does an operation with several steps, or one used in two places | An action in `app/Actions` |
| Builds a response used in two places | A resource in `app/Http/Resources` |
| Turns a failure into a response | The exception, extending `RequestRejected`, or `ProviderFailed` for an outside service that failed |
| Runs in the background | A job in `app/Jobs` |

For a small function that helps other code:

1. Used by one class: a private method of that class.
2. About a model's data: a method of that model.
3. About other structured data: a class for that data in `app/DTOs`, such as `RegionLayout` or `Condition`.
4. Anything else used in several places: `app/Helpers`.

Five more rules:

- Build a new feature like its closest existing sibling, and share code between them instead of copying it.
- Organize by domain. Code for worlds goes in the `World` folder of each layer, in the subfolder of its topic.
- Receive what a class needs through its constructor or method.
- Keep related methods together in one class. Split a class when its parts change for different reasons.
- Add an interface or a pattern when there are already two cases that need it.

## Testing

Tests use [Pest](https://pestphp.com/). Most tests should be feature tests.

```bash
# Create a feature test
php artisan make:test --pest SomeFeatureTest

# Create a unit test
php artisan make:test --pest --unit SomeUnitTest
```

- Fake every web request with `Http::fake()`. `tests/TestCase.php` makes a test fail when it sends a real one through Laravel's HTTP client.
- Use model factories for test data. Check existing factory states before manually setting attributes.
- Do not delete tests without explicit approval.
- Do not write verification scripts or use tinker to verify things that tests already cover.

## Database

- **Never edit existing migration files.** Always create a new migration to modify the schema.
- When adding a new model, create a factory and seeder alongside it.
- Use `php artisan make:model --help` to see available options for scaffolding related files in one command.

## Adding a New LLM Provider

1. Create a class in `app/Services/LlmProviders/` that implements `App\Contracts\LlmProvider`. Send its requests with `LlmRequest`, and use `StreamsToListener` with an `App\Contracts\AnswerBuilder` of its own to stream its answers.
2. Add a case to `app/Enums/AiProviderFormat.php` and map it to the class in `providerClass()`.
3. Add the format to `ai.formats` in `resources/js/components/ai/providerTypes.ts`, which lists the options of the form.

Image, video and voice providers work the same way, each with its own contract, enum and entry in `providerTypes.ts`.

## Adding a New Theme

1. Create `resources/css/themes/<name>.css` and declare the same CSS custom properties as the existing themes under `[data-theme="<name>"]`.
2. Import it in `resources/css/styles.css`.
3. Add a case to `app/Enums/Theme.php`.
4. Add it to the theme list in `resources/js/components/world/regions/RegionForm.tsx`, so regions can use it.

The Settings page reads its list from the enum.

## Commits & Pull Requests

- Keep commits focused. One logical change per commit.
- Write commit messages in the imperative: `Add embedding config to README`.
- Do not commit `.env`, `storage/`, `public/build/`, or IDE files.
- Do not commit or push unless explicitly asked to.

## Deployment

VERA can be deployed via [Laravel Cloud](https://cloud.laravel.com/). The queue worker and Reverb have to run in production.
