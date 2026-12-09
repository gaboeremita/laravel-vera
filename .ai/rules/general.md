---
paths:
  - 'app/**'
  - 'resources/js/**'
  - 'routes/**'
  - 'database/**'
  - 'tests/**'
---

# General

## camelCase names
Use camelCase for PHP and JS variables, JS object properties and JSON/API keys. Database columns, Eloquent attributes and arrays that map straight to columns stay snake_case.

## Comments
Write no comments by default. Comment only a non-obvious why (a hidden constraint, workaround or gotcha), on its own line above the code, without narrating what the code does or how it got there.

## Mirror the closest sibling feature
Build a new feature on the structure of its closest existing sibling: the same contracts, managers, provider classes, tools, jobs, events, table shapes, components, hooks and Tailwind classes. Reuse the sibling's code rather than copying it. When the new feature would repeat the sibling's code with only names changed, move that code into a shared base both use, and keep only the real differences in each feature.

## Organize files by domain
Organize files by domain. When a folder mixes several domains and grows past about 20 files, group them into domain subfolders, and put new files in the matching subfolder. Smaller folders stay flat. World code goes in a `World` folder inside each layer (`world` under `resources/js`), with subfolders for its subdomains (Quests, Residents, Creator and so on). Migrations stay flat, and factories mirror the model folders.

## Delegate decisions to the LLM
When the model can judge something from context (whether to call a tool, whether a condition holds), leave it to prose and tool descriptions. Code enforces only resources, recorded state and per-session resident sentiments.

## Scope queries to the owning record
Scope every query on user- or assistant-owned data to the actual owning record, never to an account-level default such as the user's first archive.

## Errors fail loudly
Surface every failure through a log entry, a thrown exception or an error response. Empty catch blocks and silent fallbacks are prohibited.

## Data-agnostic code
Code, migrations and seeders work on any install and never reference specific assistants, worlds, regions or ids from a local database.

## No hardcoded content caps
Put no fixed cap on content users create (levels, counts, sizes). When an existing cap gets in the way, remove it.

## They/them for characters
Refer to assistants, residents and NPCs as they/them in prompts, UI text, comments and factories, unless a specific character's gender is stated.
