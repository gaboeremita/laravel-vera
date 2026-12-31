# VERA Architecture

This document explains how VERA works. Three other documents cover the rest:

- [README.md](./README.md): how to install, configure and use the app.
- [docs/architecture](./docs/architecture/README.md): diagrams and the data model.
- [CONTRIBUTING.md](./CONTRIBUTING.md): code conventions and where new code goes.

## Overview

VERA is a web application for talking with AI assistants. Each assistant is configured in the database: their personality, prompt, expressions and opening message. LLM, voice, image and video providers are also database records, managed in the app, with a fallback described in `config/ai.php`.

Assistants answer in the web app, in Discord and in Telegram. Assistants and NPCs can also live in **worlds**: 3D places the user explores in first person and where they talk to the residents. See [Worlds](#worlds).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Laravel 13 (PHP 8.4) |
| Frontend | React 19 with Vite and React Router |
| Styling | Tailwind CSS v4 |
| LLM | Any OpenAI-compatible API, or Anthropic |
| Voice input (STT) | whisper.cpp (`whisper-server`), set in `.env` |
| Voice output (TTS) | OpenAI-compatible servers (Orpheus, KittenTTS), OpenAI TTS, Deepgram or ElevenLabs |
| Voice activity detection | `@ricky0123/vad-web`, which runs the Silero model in the browser |
| 3D | Three.js with React Three Fiber; `@pixiv/three-vrm` for avatars |
| Embeddings | Ollama |
| Database | PostgreSQL with vector search |
| Live updates | Laravel Reverb |
| Auth | Laravel Sanctum (session cookies) |

---

## High-Level Architecture

```
Browser (React)                Discord (node-discord-api)        Telegram (services:telegram)
    |                                  |                                  |
    | JSON + session cookie            | JSON + Sanctum token             | long polling
    v                                  v                                  v
Laravel: routes → form request → controller → action or service → Eloquent models
    |
    |-- ChatMessageHandler    every chat message, from every channel
    |-- Provider managers     LlmManager, TtsManager, ImageGenManager, VideoGenManager
    |-- SttProvider, EmbeddingProvider    one service each, set in .env
    |-- Queue jobs            embeddings, summaries, videos, backgrounds, quest endings
    |-- Reverb                live updates to the browser
    v
PostgreSQL and the public storage disk
```

Laravel serves one Blade view that loads the React app. After that, the browser talks to Laravel through the JSON API and never calls an AI provider itself.

### Where Code Lives

Both halves are organized by domain, with the same names where they match: `Ai`, `Assistants`, `Chat`, `Conversations`, `World`. Inside `World`, the folders are `Activities`, `Creator`, `Facts`, `Inventory`, `Narration`, `Navigation`, `Quests`, `Regions`, `Residents` and `Sessions`.

| Folder | What it holds |
|---|---|
| `app/Http` | Controllers, form requests and API resources |
| `app/Actions` | Operations with several steps, or used in more than one place |
| `app/Services/Chat` | The chat pipeline: channels, commands, prompt contributors and tool providers |
| `app/Services/AgentLoop` | The tool-calling loop and every tool |
| `app/Services/*Providers` | The API clients of each AI service, with a manager for those whose models the user chooses |
| `app/Directors`, `app/Builders` | System prompt assembly |
| `app/Models` | Eloquent models |
| `app/DTOs`, `app/Enums`, `app/Contracts` | Values passed between classes and structured data with its own questions, fixed sets of values, and interfaces |
| `app/Exceptions` | Failures that build their own error response |
| `app/Jobs`, `app/Events`, `app/Listeners` | Queued work and what triggers it |
| `resources/js/pages` | One component per route in `app.tsx` |
| `resources/js/components` | Components, by domain |
| `resources/js/hooks` | State and API calls |
| `resources/js/store` | The Redux store: state that components share, and the cache of what the server sends |
| `resources/js/utils` | Functions without state, including the `api.ts` fetch wrapper |

[CONTRIBUTING.md](./CONTRIBUTING.md#where-code-goes) says which folder new code belongs in.

---

## Backend

### Routing

`routes/web.php` serves the React app, login and logout, the voice detection scripts (see [Serving VAD's WASM Assets](#serving-vads-wasm-assets)) and the signed links to video first frames. `routes/api.php` holds everything else, behind `auth:sanctum`. `routes/channels.php` says who may listen to each Reverb channel.

This lists the API routes with their controllers:

```bash
php artisan route:list --path=api --except-vendor
```

**Ownership.** `AppServiceProvider::bindRouteRecords()` loads these route parameters among the signed-in user's own records, so a controller receives a record the user owns, or the request ends with a 404:

| Parameter | What the controller receives |
|---|---|
| `{assistant}` | The user's `AssistantUser`, the pair of user and assistant |
| `{archive}` | The user's `Archive` |
| `{npc}` | One of the user's NPCs, as an `Assistant` |
| `{world}` | A `World` the user is one of the users of |
| `{session}` | The user's `WorldSession` in the `{world}` of the same address |

The records inside a world or an assistant, such as `{region}` or `{pose}`, are looked up among the records of their parent in the address.

### Controllers

A controller receives checked input, calls an action or a model, and returns the response. Input is checked in form requests or, for a rule or two, in the method. `app/Http/Resources` defines the response formats that more than one place uses.

**Errors.** A controller refuses a request with `abort()`, `abort_if()` or `abort_unless()`, a status and a message for the user. A failure further inside is an exception that builds its own response, so controllers don't catch it:

| Exception | Status | When |
|---|---|---|
| `RequestRejected` and the classes that extend it | 422 | The request can't be done as things stand, such as an unknown chat command or not enough credits |
| `ProviderFailed` | 502 | An AI service or the Discord bridge didn't answer, or answered with something unusable |

These controllers do something their name doesn't tell:

- **`Ai\ProviderController`** and **`Ai\ProviderModelController`** are the abstract base of the eight controllers for LLM, image, video and voice providers and their models. Each of the eight gives the user's providers of its type, its format enum and the rules of the fields only that type has.
- **`SettingsController`** has two methods. `show` returns the settings of one assistant, and `update` saves any of them: the theme, the selected models, the voice, the Discord voice reply mode, what is streamed and the branding. `SaveBranding` keeps the company name and colors in the settings and the logos in the `images` table, one per `BrandLogo` case, with SVG files cleaned by `CleanSvg`. `UpdateSettingsRequest` accepts only models of the user's own providers and, for an assistant in agent mode, only an LLM that supports tools.
- **`AssistantPromptController`** saves the prompt, checked by the `ValidPromptStructure` rule: every value is a string, a list of strings, or an object with the same structure.
- **`ArchiveController`** saves an archive through `SaveArchive`, which deletes the entries listed in `removedEntryIds` and saves the ones it receives with `SaveEntry`. That action queues `EmbedArchiveEntry` for a new entry or a changed text. `export` streams the archive as a Markdown file. `search` returns ranked `{id, score}` pairs, because the page already has the entries.
- **`DocumentController`** adds Markdown files to an archive. `ReadMarkdownFiles` takes them from the uploads, opening zip and rar files with `bsdtar`, and `SaveDocuments` saves them in one transaction, next to the archive's documents or in place of them all. If any file can't be read, nothing changes. PHP drops the files past `max_file_uploads` without an error, so the client sends how many there are and `AddDocumentsRequest` checks that they all arrived.
- **`DraftController`** turns a document into drafts of entries, which the user accepts or rejects. `StartDrafting` splits the document into parts at its headings (`SplitDocument`) and queues a batch with one `DraftDocumentEntries` job per part. `StartAllDrafting` does so for every document of an archive that has no drafting done or under way. Each job asks the archive's drafting model for entries through the `draft_entries` tool and saves them in `drafts`. A job runs once, and if one fails, `EndDrafting` deletes the drafts of the whole document and records the error. Each start has its own `drafting_run`, so jobs of an earlier run, or of a text replaced since, save nothing. `CheckDraft` finds the numbers and names the source doesn't have. `AcceptDraft` saves the entry with its document and excerpt.

**Prompts.** A prompt is a class in `app/Prompts`, in the folder of its domain, that extends `Prompt` and returns the parts of its text.
- **`ConversationBrowserController`** lists every conversation the user can see, including the ones between residents. `ConversationController` covers the user's chats with one assistant.
- **`DiscordController`** and **`AssistantDiscordChannelController`** are described in [Discord Integration](#discord-integration), and the memory controllers in [Conversation Memory](#conversation-memory).

**Archive search.** `SearchArchiveEntries` runs a full-text query on titles and contents and a vector query on embeddings (minimum similarity 0.50, see `specs/003-archive-search-filter/research.md`), and merges both lists with Reciprocal Rank Fusion (k = 60). Entries without an embedding are still found by the full-text query.

### Chat Turn Pipeline

Web chat, Discord and the Telegram bot share one pipeline in `app/Services/Chat/`. What differs per place is described by a channel profile (`App\Contracts\ChatChannel`): `Channels\WebChat`, `Channels\DiscordChat` and `Channels\TelegramChat`. A profile lists the prompt sections it leaves out, its prompt contributors, its tool providers, its commands, whether it rejects unknown commands, whether its replies keep their expression tags, whether it names new conversations, and how it builds the history.

| | Web | Discord | Telegram |
|---|---|---|---|
| Sections left out | `opening_message` | `opening_message`, `secret trigger`, `creator mode` | `opening_message` |
| Extra prompt | world scene, inventory, activities, facts, quests | Discord environment, world scene | world scene |
| Tools | agent mode, world navigation, inventory, facts, quests, sentiments | sentiments | sentiments |
| Commands | `/create-image`, `/create-video`, `/change-background`, `/send-voice-message`, and one for each [skill](#skills) | `/create-image`, `/create-video`, `/send-voice-message` | none |
| Unknown command | 422 listing the commands | sent as chat | sent as chat |
| Expression tags | kept in the stored reply | stripped and parsed | stripped and parsed |

Each channel hands its message to the pipeline as an `IncomingChatMessage`: `ChatMessageController` for web chat, `WorldConversationController` for chat in a world, `DiscordMessageController` for Discord and `TelegramPollCommand` for Telegram.

**`ChatMessageHandler`** matches a leading `/command` against the profile's commands (`App\Contracts\ChatCommand`, one class each in `Commands/`) and runs it with the rest of the message as its argument; any other message goes to `ChatTurnRunner`. Commands check their input first and store the user message only once it passes.

**`ChatTurnRunner`** runs a plain chat turn:
1. `StoreUserMessage` saves the user message and its first image.
2. It resolves a `ChatTurnContext`: the model, the turn mode, the sentiment, and for spoken replies the voice model and TTS provider.
3. `Prompt\ChatPromptBuilder` removes the profile's sections and runs each prompt contributor (`App\Contracts\PromptContributor`) in the profile's order.
4. `Tools\ChatToolset` gathers the tools of each tool provider (`App\Contracts\ToolProvider`), made fresh for the turn.
5. `ChatModelRunner` keeps the tools the user picked for the assistant (see [Picked Tools](#picked-tools)) and calls the model: a single `chat()` without tools, `AgentLoopRunner` with them. In the web chat, `LiveReply` listens to the model and shows the reply while it is written (see [Live Replies](#live-replies)).
6. The reply is parsed for tags, and the TTS provider reads its speaking instructions from it. `StoreAssistantReply` saves the reply and queues a summary when enough messages have built up (see [Conversation Memory](#conversation-memory)).
7. Tool providers that implement `ReportsTurnOutcome` or `ChoosesReplyAction` add what the turn changed (inventory, learned facts, quest offers, the resident's chosen action).
8. For a voice message, `SynthesizeSpeech` turns the reply into audio.

**History.** The client sends only the new message. `BuildConversationHistory` reads the earlier ones from the database and keeps between 50 and 99 of them. The first message it keeps changes only once every 50 messages, so consecutive requests start with the same text and the provider can reuse its cache.

**Term rules.** A section of an assistant's prompt can hold rules such as `hearing -> audiencia`, where a term has to appear in the reply as another one. `MarkTermRules` finds the terms in the user's message and marks them in the copy the model receives. Specified in `specs/022-prompt-term-rules/`.

**Spoken replies.** `App\Enums\ReplyDelivery` says how a reply reaches the user: `Text`, `LiveVoice` (web voice mode, where the browser asks for the audio) or `VoiceMessage` (`/send-voice-message` and Discord voice replies, where the server sends the audio with the reply). Both spoken deliveries get the same prompt from `Prompt\SpokenReplyPrompt`, described in [Prompt Architecture for Voice Mode](#prompt-architecture-for-voice-mode).

**Event reactions.** `ReactToChatEvent` writes the assistant's in-character reply to something a command did (an image sent, a video started, a background changed), with no tools.

### LLM Provider System

Every LLM client implements `App\Contracts\LlmProvider`: `chat(messages, tools, conversationKey)` returns an `LlmResponse` with the text, the model's reasoning, the tool calls and the token usage. Messages have one format for every provider, tool calls and tool results included, and each client translates them to its own API.

`App\Enums\AiProviderFormat` maps a provider's `format` to its client:

- **`GenericProvider`** (`generic`) calls any OpenAI-compatible chat completions API. It reads the model's reasoning from the response field named by `AiModel.thinking_key`.
- **`AnthropicProvider`** (`anthropic`) calls the Anthropic Messages API, with extended thinking. That API takes system text apart from the messages, so the client joins every system message there.

`streamingTo(HearsAnswer)` returns the same client with a listener, which hears the thinking and the reply as the model writes them. `chat()` still returns the complete answer.

Both use `LlmRequestSettings`, which turns a model's saved settings into the request: the fields built from the provider's `config_schema` and the model's `config` (`ParameterBuilder`), the model's `additional_config` merged on top, the conversation key and the timeout. `LlmRequest` sends it and throws `ProviderFailed` when the connection or the request fails, or when the provider reports an error.

With a listener, `LlmRequest` asks for a stream. `StreamedAnswer` reads its events until the model's timeout, and the client's `AnswerBuilder` (`GenericAnswerBuilder` or `AnthropicAnswerBuilder`) puts them together in the format of an answer that comes whole, so both kinds are parsed by the same code. An answer cut off before its end fails.

**`App\Services\Ai\ProviderManager`** is the abstract base of `LlmManager`, `TtsManager`, `ImageGenManager` and `VideoGenManager`. Each manager states its model class, its settings key and its block of `config/ai.php`. The base finds the model an assistant uses and builds its client:

- `selectedModel(AssistantUser)` loads the model named in the assistant's settings, among the user's own models only. It returns `null` when none is selected, or when the selected one was deleted, which it also logs.
- `fallbackModel()` builds the model described in `config/ai.php` in memory, without saving it.
- `forModel(?ProviderModel)` returns the client of the given model, or of the fallback when there is none.
- `forAssistantUser(AssistantUser)` does both steps: the selected model, or the fallback.

### TTS Provider System

Voice providers follow the same design: `VoiceProvider` and `VoiceModel` records owned by a user, `TtsManager`, and `App\Enums\VoiceProviderFormat`, which maps each format to its client. `VoiceProviderSeeder` gives every existing user ready-to-use presets.

A client implements `App\Contracts\TtsProvider`: `synthesize()` returns the audio and `contentType()` says what kind it is. `HttpTtsProvider` is the base of the four clients. It sends the request, applies the timeout, uses the model's first voice when none is chosen, and throws `ProviderFailed` when the request fails. Each client only states what differs:

| Format | Client | What differs |
|---|---|---|
| `openai_compatible` | `OpenAiCompatibleTtsProvider` | Posts `{model, input, voice}` and returns WAV. Orpheus-FastAPI and Kitten-TTS-Server use this format |
| `openai_tts` | `OpenAiTtsProvider` | The same request, plus `instructions` on how to say the text |
| `deepgram` | `DeepgramTtsProvider` | `Authorization: Token` header and the model in the query string; returns MP3 |
| `elevenlabs` | `ElevenLabsTtsProvider` | `xi-api-key` header and the voice id in the address; returns MP3 |

A service that can be told how to say a text also implements `SteerableTtsProvider`. Its `speakingInstructions(reply)` builds those instructions from the LLM's reply. `OpenAiTtsProvider` combines the reply's emotion tag with the `tts instructions` section of the voice model's prompt.

`TtsManager::selectedVoice()` returns the chosen voice, or `null` when the voice model it was chosen with no longer exists, so the fallback model speaks with its own voice.

### Prompt System

The system prompt is assembled on the backend from data in the database.

**`PromptBuilder`** renders a section into text: a string as it is, a list as comma-separated values, and an object as labeled sub-sections.

**`PromptDirector`** holds the sections and orders them by how often they change, so the start of the prompt stays the same between turns and the provider can reuse its cache:

1. **Unchanging** sections: the assistant's own prompt and whatever `append()` adds, such as the provider's and model's prompts (`withModelPrompts()`) and the world context.
2. **Occasional** parts: the long-term memory summaries (`withLongTermMemory()`) and what `addOccasional()` adds, such as the [Discord context](#discord-context).
3. **Turn** entries: what changes with every message, added with `addToTurn()` under one of the `TurnSection` headings: current state, recent activity, retrieved knowledge and relationship state. `withRetrieval()` adds the archive entries that `RetrieveArchiveEntries` found closest to the user's message here, each with an id. When the assistant shows [sources](#sources), `RetrieveForAnswer` also saves what those entries said.

It only assembles: whoever adds a section looks up its data first. `only()` and `except()` choose which sections are included. The result is a `PromptLayout`. `ComposeChatRequest` puts the first two in the system message, then the history, and the turn entries at the start of the user's latest message, inside a `<conversation_context>` block.

### Models

The [data model page](./docs/architecture/03-data-model.md) has the tables and their relationships. These facts are not visible there:

- **Conversations have two parties.** Each has an `owner`, who started it, and a `counterpart`. Either can be a user or an assistant, so residents' conversations with each other use the same table. `AssistantUser::conversations()` returns the user's chats with that assistant.
- **`AssistantUser`** is the pair of a user and an assistant. Its `setting()` reads one setting from the database on every call, and `saveSettings()` changes the given settings and keeps the others.
- **The four provider models** extend `App\Models\Ai\Provider`, which encrypts and hides `api_key` and adds `has_key`. Their model records extend `App\Models\Ai\ProviderModel`. `prompt` is plain text on all of them except the voice records, where it is a tree of sections like an assistant's prompt.
- **`Message.expression`** stores the emotion, pose, world action and tags of a reply. `Message.source` marks lines that aren't chat, such as a resident's own decisions, which the history leaves out.
- **`Message.usage`** has one entry for each model call made to write a message, as the provider sent it: the tokens, and the cost when the provider gives one. `Subagent.usage` does the same for a subagent. The "Usage" block in the chat shows them one by one and added up.
- **`VoiceModel.voices`** is a list of suggestions. The voices that work depend on the server.
- **`Video`** holds emotion videos and generated videos. The generation columns are empty on emotion videos.

### Commands

| Command | What it does |
|---|---|
| `php artisan services:telegram` | Runs the Telegram bot until it is stopped |
| `php artisan emotions:sync` | Creates and updates `Emotion` records from the files in storage |
| `php artisan assistant:import` | Creates an assistant from a JSON file |
| `php artisan poses:share-files` | Makes poses with the same animation share one file |
| `php artisan db:seed --class=VoiceProviderSeeder` | Gives every existing user the preset voice providers; safe to run again |

[Deployment and operations](./docs/architecture/07-deployment-and-operations.md) lists the queued jobs with their retries.

---

## Frontend

### Routing

`app.tsx` defines the routes, one page component each. Two layouts wrap them:

- **`AuthenticatedLayout`** checks the session, and sends the user to `/login` without one. It shows the toasts and the portrait beside every page, and listens for finished videos, so the notice reaches any page.
- **`AssistantLayout`** wraps everything under `/assistants/:assistantId`. It reads the assistant, their conversations and their settings, and gives what most of its pages need to them through the outlet context.

### State

The Redux store in `resources/js/store` holds the state that components far apart share:

- `toasts` has the messages on screen. Any code shows one by dispatching `toastShown`.
- `theme` has the current theme and whether it is dark.
- `portrait` has who the portrait shows, their emotion and pose, and whether a world hides it.
- `waitingMessages` has the message that waits for its reply in each conversation, so a chat the user leaves and opens again still shows that the assistant is answering.
- `madeItems` has the items residents made for the player that wait to be shown.
- `serverApi` caches what the server sends.

All other state lives in hooks and is passed down through props and the outlet context.

Every page reads and changes server data through the endpoints of `serverApi`, one file per resource next to it, such as `archives.ts`, with those of a world in `store/world`. A page that opens again shows the cached copy at once and reads it from the server again. A mutation names the tags of what it changed, and everything on screen that shows it reads it again, even while other requests are pending. An edit form keeps its own draft, and `useFreshAnswer` tells its page when the server has answered, so the draft never starts from an old copy. `useFormDraft` keeps a draft while its data is read again, and starts it over when the saved values change.

`useConversationChat` shows a conversation and sends its messages for both `ChatPage` and `WorldChat`. What the server broadcasts, such as a finished video, is written into the cached conversation through `useConversationEvent`. The pieces of a reply being written stay in `useLiveReply`, because only the open chat shows them.

In a world being played, the `visit` query in `store/world/visits.ts` holds where the player is: the region, the session as it goes on, and when they came in. Opening the world resumes the session and reads the world and its region again. `regionEntered` takes the player to another region: it reads the region and the session first and then changes the visit at once, and the new `enteredAt` builds the scene again. When one of them can't be read, or a trip failed and the server doesn't confirm that the player is still in the region they see, the session is opened again. The player then appears where the server has them, or the error screen shows. An answer that changes what the player holds or knows is written into the cache by its endpoint through `inventoryReceived` and `factsLearned`, which also tell the player what changed, and a reply in the chat goes through the same two.

The hooks in `hooks/world` run what goes on in the world, such as the residents' decisions and conversations, and send their requests with `dispatch(endpoint.initiate(…, { track: false }))`, so their results don't stay in the store.

### Requests

`utils/api.ts` sends every request. `readJson()` returns the body of a successful response, and `ensureOk()` is for responses without a JSON body. Both throw the server's reason when the request fails; the error carries the `status` and, for a validation failure, the `errors` by field.

An endpoint states what the user hears when its request succeeds or fails, and `requestServer` shows it. The requests that aren't endpoints are the ones about who is signed in, the ones that send or answer with a sound or a file, and the broadcast connection's own.

### Theme System

`app/Enums/Theme.php` lists the themes. Each has a CSS file in `resources/css/themes/` that sets colors (`--chart-1` to `--chart-8` are the series of a chart, starting from its accent; a chart with more series continues with darker and lighter shades of them, and a funnel or a treemap without groups fades the first one), fonts, radii and shadows under `[data-theme="<value>"]`. Spacing and layout are in `base.css`, so changing the theme never moves anything.

`AssistantLayout` reads the assistant's theme from the settings and dispatches `changeTheme`, which sets `data-theme` on `<html>` and records the theme in the store. The settings response lists the themes from the enum, so a new case appears on the Settings page by itself. A region of a world has a theme of its own (see [World Theme](#world-theme)).

### Provider Pages

The LLM, image, video and voice provider pages are one component, `ProvidersPage`, which receives a type from `components/ai/providerTypes.ts`. A type states what differs: titles, routes, the setting that stores the selected model, formats, the empty provider and model, placeholders, and the form parts only that type has. The keys of the empty provider and model are the fields sent when saving.

- `useProviders(type)` loads and edits the providers and models.
- `useActiveModel(type, assistantId)` reads and saves which model the assistant uses and, for voice, which voice.

On the Voice page, picking a voice also selects its model. The voice is a text input with the model's `voices` as suggestions, because the server decides which voices exist.

### Prompt Editing

A prompt is a tree of sections. `promptTree.ts` holds the functions that change the tree, such as adding or renaming a section. `usePromptTree` keeps a prompt while it is edited, in the form or as JSON, and saves it with the function it receives. Without one, the form that contains it sends the prompt, as when creating an assistant. `usePrompt` is the same for the assistant's own prompt, which it also loads and deletes.

`PromptTreeEditor` shows the form (`PromptEditor`) or the JSON text.

### Archive Search

`useArchiveSearch` finds an archive's entries in two steps. It matches titles, contents, keywords and tags in the browser on every keystroke. After 400 ms without typing, and from two characters on, it also asks the server for related entries and merges both lists by entry, with the entries found both ways first. Entries found only by the server carry a sparkle icon. If that request fails, the browser's matches stay.

### Portrait

`ActivePortrait` reads from the store who the portrait shows and what they are doing, and gives it to `Portrait`. An image assistant shows the picture or video of the current emotion. A 3D avatar assistant shows their VRM model in `VrmAvatar`, playing the current pose. Between poses the `default` one repeats. In the chat, `thinking` repeats while the assistant works on a reply, and `talk` while its text arrives or it is read aloud.

### Live Updates

`echo.ts` connects to Reverb. The browser listens to these private channels:

| Channel | What arrives |
|---|---|
| `conversation.{id}` | The reply being written, and progress of subagents, generated videos and avatar backgrounds |
| `user.{id}` | The notice that a video is ready or failed |
| `world-session.{id}` | Quest progress and endings |

Hooks on the same channel remove only their own listener when they unmount, because leaving the channel would also stop the other hook.

### Live Replies

The web chat shows the assistant's thinking and reply while the model writes them. Each has a checkbox on the Settings page, both on by default and saved under `streaming` in the assistant's settings. Discord, Telegram and worlds get complete replies (`ChatTurnContext::liveTexts()`).

- **`LiveReply`** groups what the model writes and broadcasts a `ReplyStreamed` piece about every 150 ms. It holds an unfinished tag, source mark or term placeholder until its closing bracket arrives. A reply that starts as a report is held back, because `deliver_report` checks it first.
- **`useLiveReply`** adds the pieces up in the order of their numbers. After a lost piece it adds nothing more.
- The answer to the POST request replaces the live text, and it is the one that is saved. When a broadcast fails, `LiveReply` reports it once and stops, and the reply still arrives complete.

---

## Data Flow: A Single Chat Turn

```
1.  The user sends a message.
2.  useConversationChat adds it to the list, with a pending reply.
3.  POST /api/assistants/{assistant}/conversations/{conversation}/messages
    body: { requestId, message: { content, images? }, voice_mode? }
4.  ChatMessageController → ChatMessageHandler: a command, or a chat turn.
5.  ChatTurnRunner saves the user message and resolves the model, turn mode and sentiment.
6.  ChatPromptBuilder builds the system prompt from the assistant's prompt and the
    contributors: expression tags, archive entries, memory, world, sentiments.
7.  ComposeChatRequest joins the prompt, the history and the new message.
8.  ChatModelRunner calls the LLM, through AgentLoopRunner when the turn has tools.
    LiveReply broadcasts what the model writes, and useLiveReply shows it.
9.  StoreAssistantReply saves the reply. ChatReplyResource returns it.
10. The hook reads the emotion or pose tag, updates the portrait and shows the text.
```

When a request fails and the error text contains `timeout`, `execution time`, `502` or `504`, or a proxy answers 502 or 504 without a reason, `sendMessage` in `store/messages.ts` sends it again with the same `requestId`, up to three attempts in all. `ChatRequestReplies` runs each request once: a repeated one waits for the reply that is being written or gets the one already given. When the first attempt failed, the turn runs again with the copy of the message it saved, which `messages.request_id` finds.

---

## Voice Mode

Voice mode adds speech around the text chat. Speech-to-text (STT) turns the microphone's audio into a message, and text-to-speech (TTS) reads the reply aloud. The LLM only receives and returns text.

STT is one service for the whole app, set in `.env`. TTS providers are database records the user manages on the Voice page (see [TTS Provider System](#tts-provider-system)).

### Pipeline Diagram

```mermaid
sequenceDiagram
    participant U as User
    participant B as Browser
    participant L as Laravel
    participant W as whisper-server
    participant LLM as LLM provider
    participant T as TTS provider

    U->>B: speaks
    B->>B: voice detection (Silero) finds the end of the speech
    B->>L: POST /voice/transcribe (WAV)
    L->>W: audio
    W-->>L: transcript
    L-->>B: { text }
    B->>B: drop transcripts that are only sounds
    B->>L: POST .../messages (voice_mode: true)
    L->>LLM: system prompt for spoken replies + history
    LLM-->>L: reply
    L-->>B: { content, tts_instructions }
    B->>B: show the reply, remove *actions* from the speech
    B->>L: POST /voice/synthesize { text, instructions? }
    L->>T: text and the selected voice
    T-->>L: audio
    L-->>B: audio
    B->>U: plays it and keeps listening
```

### Infrastructure Stack

The speech services are separate processes. Laravel, Herd and the queue don't start or restart them. The [README](./README.md#voice-mode) has example setups.

| Service | Default port | Role |
|---|---|---|
| `whisper-server` (whisper.cpp) | `8080` | Transcribes audio |
| Orpheus-FastAPI | `5005` | Orpheus's speech API; builds the prompt and decodes the audio |
| `llama-server` (llama.cpp) | `8081` | Runs the Orpheus model for Orpheus-FastAPI |
| Kitten-TTS-Server | `8005` | KittenTTS's speech API and model, on the CPU |

**Orpheus needs llama.cpp.** Orpheus-FastAPI wraps the text in special tokens (`<|audio|>{voice}: {text}<|eot_id|>`) that make the model generate audio. Ollama's `/v1/completions` doesn't apply them reliably, so the model sometimes answers with ordinary text, which is heard as garbled speech or silence. `llama-server` applies them.

### Backend: Provider Contracts

**`SttProvider`** has one method, `transcribe()`. `AppServiceProvider` binds it to `WhisperSttProvider`, which sends the audio to whisper.cpp's `/inference` with the `AI_STT_*` settings. Every assistant uses the same service.

**`TtsProvider`** is resolved for each request by `TtsManager`, from the voice model the assistant uses. The `AI_TTS_*` settings describe the fallback, used when no voice model is selected.

`SynthesizeSpeech` turns text into audio for both the `/voice/synthesize` endpoint and voice messages. A voice message speaks the first 200 characters of the reply, without its leading tags and narrated actions.

### Prompt Architecture for Voice Mode

A reply is spoken when the web request has `voice_mode: true`, when the message is `/send-voice-message`, or when Discord answers a voice note in the `both` or `voiceOnly` mode. `SpokenReplyPrompt` then changes which sections the prompt has:

| Section | Text reply | Spoken reply | Reason |
|---|---|---|---|
| `style rules` | included | left out | Describes how written text looks, such as actions between asterisks |
| `OOC mode` | included | left out | Works with typed parentheses |
| `image handling` | included | left out, unless an image was sent | Spoken messages rarely carry an image |
| `voice mode` | left out | included, unless the voice provider's prompt has `instructions` | The assistant's own way of speaking aloud |
| `voice provider prompt`, `voice model prompt` | left out | included when the selected provider or model has one | What that voice service can do |

All of these are data. `voice mode` is a section of the assistant's prompt, edited on the Prompt page, and the last two are edited on the Voice page. A section that doesn't exist adds nothing.

The provider's and model's prompts are separate from the assistant's so that instructions for one service, such as Orpheus's `<laugh>` tag, disappear when the assistant changes to a service that can't follow them.

**`tts instructions`** is a section of the voice model's prompt that `OpenAiTtsProvider` also reads. It combines that text with the reply's emotion tag and sends the result to OpenAI as instructions on how to speak.

**Expression tags and vocal tags** are different things:

| | Expression tag | Orpheus vocal tag |
|---|---|---|
| Format | `[emotion: name]` or `[pose: name]` | `<laugh>`, `<chuckle>`, `<sigh>`, `<cough>`, `<sniffle>`, `<groan>`, `<yawn>`, `<gasp>` |
| Defined by | The assistant's emotions or poses | Orpheus |
| Position | At the start of the reply | Anywhere in the spoken text |
| Used by | The portrait or avatar | Orpheus, which voices it |

### Voice Settings

An assistant's voice is two keys of their settings: `tts_model_id` and `tts_voice`. The server accepts any voice name, because only the speech service knows which voices it has. `TtsManager` reads both from the database for every text it speaks.

### Serving VAD's WASM Assets

`@ricky0123/vad-web` detects when the user starts and stops speaking. Its `onnxruntime-web` dependency uses `require()`, which Vite's dependency bundling can't process, so `welcome.blade.php` loads the library's own bundle with a `<script>` tag and `useVoiceMode.ts` reads it from `window.vad`.

The bundle, the Silero models and the WASM files are copied from `node_modules` to `public/vendor/vad/`, which git ignores. The `.mjs` files are in `storage/app/vad/` and are served by `VadAssetController`, because Herd's web server sends `.mjs` files with a content type that browsers refuse to run.

### Frontend: From Speech to Reply

`useSpeechInput` gives a chat its two ways of talking, voice mode and [dictation](#dictation), and ends one when the other starts.

`useVoiceMode` starts and stops the microphone. `MicVAD` keeps the callback it was created with, so the hook passes it one that reads the current callback from a ref; otherwise later messages would use the state of the first one.

Each time the user stops speaking:

1. `useVoiceMode` sends the audio to `/voice/transcribe`, one phrase at a time so they stay in order, and calls `onWords` with the result. `spokenWords()` removes the sound descriptions whisper adds for noise, such as `[BLANK_AUDIO]` or `(water splashing)`, and a transcript with nothing else is dropped.
2. `ChatPage` or `WorldChat` sends the words as a chat message with `voice_mode: true`.
3. The same component sends the reply to `/voice/synthesize` without its actions (`stripForSpeech()`) and plays the audio. In a world, the voice comes from where the resident stands.

### Dictation

`useDictation` makes one recording from the first press of the button to the second, and adds its words to one field. It sends no message, so the user can correct them first. Each field joins through `useDictationField`: the message input, and the own answer of a text question in `QuestionCard`. While one is dictated, the others can't start.

1. `recordMicrophone()` records with the browser's `MediaRecorder`, which needs no voice detection. `RecordingWave` draws the level of the sound meanwhile.
2. The recording goes to `/voice/transcribe` as a webm or mp4 file, depending on the browser. whisper.cpp reads them because it runs with `--convert`.
3. The field adds the words after the text it already has (`addWords()`).

A field that goes away, such as when the user leaves the chat, turns the microphone off and discards the recording.

### Known Limitations

- **Orpheus is slow.** It generates audio as thousands of tokens, one at a time, which takes 5 to 15 seconds per reply on consumer hardware. Neither Orpheus-FastAPI nor the app streams audio. KittenTTS answers in under a second on the CPU.
- **Voice lists can be out of date.** `VoiceModel.voices` isn't read from the speech service, so it doesn't change when the service loads another model. The provider's `instructions` can say where to find the current voices.
- **No speed setting.** Only the voice can be chosen.
- **One STT service for the whole app.** It can't be chosen per assistant.
- **Orpheus uses few vocal tags.** Even when its prompt asks for them often, only a small part of the replies has one.
- **The speech services don't start on their own.** After a restart of the machine, they have to be started again.

---

## Discord Integration

Assistants can chat in Discord servers and direct messages. Discord delivers messages over a connection that has to answer a heartbeat about every 40 seconds, and a PHP process waiting for an LLM would miss it. A separate Node.js service, [node-discord-api](https://github.com/gaboeremita/node-discord-api), called the bridge here, keeps that connection and holds the bot tokens. It calls this app over HTTP with a Sanctum token of the user's, and this app never talks to Discord directly.

### Pipeline Diagram

```mermaid
sequenceDiagram
    participant U as Discord user
    participant B as node-discord-api
    participant L as Laravel
    participant LLM as LLM provider

    U->>B: sends a message in a channel
    B->>B: check the channel's trigger mode
    Note over B: stops here when the message doesn't trigger the assistant
    B->>L: POST /discord-messages { channel_id, message_id, content, images? }
    L->>L: find or create the assistant's conversation for the channel
    L->>L: save the user message
    L->>L: load the channel's history, with the other assistants' messages
    L->>LLM: system prompt with the Discord context + history
    LLM-->>L: reply
    L->>L: save the reply without its tags
    L-->>B: { content }
    B->>U: posts the reply, split to fit Discord's message limit
```

### Trigger Modes

Each assistant has a trigger mode per channel. This app stores it, and the bridge reads it from the settings endpoint every 60 seconds and applies it.

| Mode | The assistant answers |
|---|---|
| `off` | Nothing. A channel without a saved mode is off |
| `always` | Every message that isn't from a bot |
| `mention` | Messages that mention them with Discord's `@` |
| `mentioned_by_name` | Messages with their name in the text, which lets another bot address them |

### Multi-Assistant Shared Channel Awareness

Several assistants can share a channel. Each has their own conversation for it, so memory and summaries stay separate. `BuildConversationHistory::forDiscordChannel()` adds the messages of the other assistants' conversations for that channel, in order of time, so an assistant knows what everyone said.

LLM APIs only know two roles, so another assistant's reply enters the history as a user message that starts with that assistant's name. When one message triggers two assistants, both conversations store it. Its `discord_message_id` is the same in both, and the history keeps one copy.

### Discord Context

`DiscordEnvironmentPrompt` adds:

- the server and channel, or the direct message, where the conversation happens
- the assistant's prompt for that server and for that channel or direct message
- the names of the other assistants in the channel

Replies in Discord have no expression tags to show, so the pipeline removes any tag before saving.

### Discovery

`DiscordController::discovery()` runs when the Discord page loads. It asks the bridge, through `DiscordService`, which servers and channels the bot is in, saves them as `DiscordServer` and `DiscordChannel` records, and returns them with the assistant's trigger modes and prompts. A direct message channel is recorded when its first message arrives. A channel can therefore be configured only after the app has seen it.

### Video Requests

`/create-video` works in Discord as it does on the web, with an attached image as the first frame. The bridge posts the assistant's reply right away. When the video finishes or fails, the queued listener `DeliverVideoToDiscord` calls the bridge through `DiscordService`:

```text
POST {DISCORD_API_URL}/assistants/{assistantId}/channels/{channelId}/videos
X-Internal-Secret: {DISCORD_API_SECRET}
{ replyToMessageId, videoUrl } | { replyToMessageId, failureReason }
```

- `replyToMessageId` is the Discord id of the user message just before the video's message.
- The listener waits up to `DISCORD_API_DELIVERY_TIMEOUT` seconds, because the bridge answers only after posting.
- A 401 or 422 fails at once. Any other failure is tried again after 10 s, 30 s, 1 min, 2 min and 5 min, and is logged when every attempt fails.

### Known Limitations

- **Assistants can't mention each other.** They know the other assistants' names. A real mention needs their Discord ids, which only the bridge has.
- **Assistants don't know which people are in a channel.** They only see who has written.
- **The bridge runs on its own.** When it is stopped, the Discord page says it can't be reached and nobody answers in Discord.
- **One failed login stops every bot.** All the bots share one process in the bridge.

---

## Worlds

A **world** is a place the user explores in first person. It contains **regions**, each with its own 3D environment (a GLB file), joined by **passages**. Assistants and NPCs live in a region as **residents**, and the user talks to them there. Each playthrough is a **session** with its own position, conversations, inventories and quests.

The specs under `specs/` (007 to 026) hold the requirements and the reasons behind each part. This section explains how they work together.

### Worlds, Regions and Residents

- **`World`** has the description, the spawn point, the narrator model, the sentiments and the creator password. A world is shared: `WorldUser` says which users have access.
- **`Region`** has the environment file, the layout read from it, the theme, the music and the activity terms. Deleting a region also deletes its environment file.
- **`PassageLink`** joins a passage of one region to a passage of another.
- **`WorldResident`** places an assistant or NPC in one region of a world, with a position, a behavior, an opening message and a prompt for that placement. An assistant can live in many worlds, but in only one region of each.

An NPC is an `Assistant` with the kind `world_npc`. They have the same prompt, poses, archive and models as any assistant, and their own list in the app.

A resident acts through tool calls, so an assistant needs a selected model that supports tools to be placed in a world. An NPC without a model uses the default one.

**Behavior:**

| Behavior | What the resident does |
|---|---|
| `stationary` | Stays at their position |
| `roam` | Walks in random directions, a short stretch at a time |
| `route` | Walks through a list of stops |
| `autonomous` | Decides what to do (see [Self-chosen activities](#self-chosen-activities)) |

A stationary or route NPC keeps to their post: they get no tools that move them.

**What a resident knows.** `AppendWorldConversationContext` adds the world to a resident's prompt, in conversation and when they decide on their own: the prompts of the world, the region and the placement, the places they can go to, their neighbours, where they and the user are, and what they did last. The assistant's own prompt is never changed.

### Sessions

`WorldSession` belongs to one user in one world. Starting a session needs a spawn point. It places the user there, copies the starting inventories (`StockSession`) and starts the quests whose requirements are met (`SyncSessionQuests`). Resuming cancels the requests and quest offers left open.

Each resident has one conversation with the user per session, found or created by `Conversation::withResident()`. It starts with the placement's opening message. These conversations also appear in the assistant's conversation list; outside the world, the assistant answers without knowing where they are.

The page saves the user's position while they walk and each resident's position, spot and posture when they change, so resuming a session finds everyone where they were. Each save names the region the position is in, and the server refuses it when the player is in another one (`LockSessionInRegion`). `TravelThroughPassage` moves the user, and the residents following them, to the linked region.

### World Theme

Each region has one of the app's [themes](#theme-system). `WorldChat` applies it while a conversation is open and restores the previous one when it closes.

### Layout markers

An environment file can describe itself. Nodes with a `vera` object in their glTF `extras` mark:

- **floors**, with a height range
- **zones**, with an outline, a name and the activities done anywhere in them; a zone can be private or inside another zone
- **objects**, and their **spots**: the place where a resident or the user sits, lies or stands to do an activity
- **passages** to other regions

`ParseEnvironmentLayout` reads the markers when the file is uploaded and stores them in `Region.layout`. Invalid markers are skipped and reported as warnings. `RegionLayout` answers questions about the result, such as which zone a position is in. When a new file has fewer markers, `ReconcilePassages` removes the links, terms and inventories that pointed to the missing ones.

A region without markers works as a plain 3D place: residents can be talked to, and they can't move on request.

### World tools

In a marked region, a resident's chat turn goes through `AgentLoopRunner` with the tools of `WorldToolbox`:

| Tool | What it does |
|------|---------|
| `where_can_i`, `what_is_in`, `describe` | Answer from the layout |
| `go_to` | Walk to a place, a thing or the user |
| `follow`, `stop` | Follow the user, or stop |
| `use` | Do an activity at a spot |
| `zone` | Do an activity of the zone they are in |
| `swim_to_edge` | Swim to the nearest side and rest there |
| `wander` | Walk around for 30 to 60 seconds |
| `plan` | Do several steps in order |
| `talk_to` | Walk to another resident, or to the user, and start talking |
| `think`, `remember` | Think, or recall a memory. Only when deciding on their own |

A resident at a post only gets the first three. One whose body can't use objects, such as an animal, doesn't get `use`, `zone` or `swim_to_edge`.

A wrong argument is returned to the model as an error, and it can call the tool again in the same turn. A resident can choose several actions in one turn, and they run one after another as a plan.

Other tools come from what the world has: `WorldInventoryTools`, `WorldFactTools`, `WorldQuestTools` and `SentimentTools` each add their own (see the sections below).

### Actions and activities

The server returns the chosen action and the browser carries it out: `executeAction()` in `residentActions.ts` walks the resident there, changes their posture and plays the pose. `ResidentActivity` records every action, and every step of a plan, with how it ended: `completed`, `failed` with a reason, or `interrupted`. The last ones are part of the resident's prompt, so they know what they did.

### Navigation

`worldNavigation.ts` divides the region into columns of 0.4 m and keeps every surface a person can stand on in each one. It is built in small parts, 4 ms per frame, so the page doesn't freeze. Routes are found with A*, stay away from walls where possible, and respect the same step and drop limits as the user. A resident who makes no progress for 2 seconds steps back and looks for another way, up to three times.

### Postures and spots

A resident is standing, sitting, lying, reclining or swimming. Each pose belongs to a posture, and each posture has its own `default` pose. A pose tag plays the version for the current posture, and never changes the posture: only actions do. A spot holds one person at a time, unless its marker sets a higher `capacity`.

Water is geometry marked as passable. A resident swims where it is deeper than 1.1 m.

### Self-chosen activities

`useResidentAgency` asks the server for an autonomous resident's next step 10 to 30 seconds after the last one ended. The wait is twice as long while they sit, lie or recline, and one to two minutes when they are more than 30 m away. A resident with `decisionSeconds` in their behavior settings waits within that range when they are nearer. It doesn't ask while:

- the resident is in a conversation, or on another floor, or more than 60 m away
- the world is paused, the resident is frozen, or the page is hidden
- the user hasn't touched the keyboard or mouse for 5 minutes

`MakeResidentDecision` builds the prompt and the resident's own model answers with a thought and, usually, an action. The thought appears in a bubble above them and is saved in their conversation. The server refuses a decision less than 8 seconds after the last one.

### Conversations between residents

When a resident uses `talk_to` on another, `StartResidentConversation` opens the one conversation those two have in the session, or continues it. `useResidentConversations` then asks for one line at a time, at least 5 seconds apart, and `GenerateResidentConversationTurn` writes it with the speaker's own model. The conversation pauses after 10 lines each, or 4 each when one of them is an NPC. The user can listen in when they are near.

### Items, Inventory and Credits

Specified in `specs/018-items-inventory-credits/`.

**Starting inventories and sessions.** A `StartingInventory` says what the player, a resident or an object has when a session starts. `StockSession` copies them into the session's own `Inventory` records. A `null` amount means unlimited.

**Transfers.** `TransferInventory` is the only code that moves items and credits. It locks both inventories, checks that the giver has enough, moves everything, and records it as `CreditTransaction` and `ItemTransfer`. It throws `InsufficientInventory` when the giver doesn't have enough.

**Residents.** A resident's prompt lists what they hold and never what the player holds. `give` hands something over. `ask_for` creates a `HandoverRequest` that the player accepts or declines, so nothing leaves the player's inventory unless the player agrees. `check_holds` tells them whether the player has an item. Between residents, items change hands and credits don't.

**Activity responses.** An object's activity can have `ActivityTerms`: a list of responses, each with a condition and effects. `UseActivity` takes the first response whose condition is met. The narrator model writes what the player reads and, for a requirement in plain language, decides whether the attempt succeeds. When it doesn't, the next response that needs no judging runs instead. Each kind of effect is a class that implements `ActivityEffect`, tagged in `AppServiceProvider`, so a new effect is a new class.

**Blocking objects.** An object whose responses can make it passable blocks the player until that happens in the session. Residents aren't blocked by it.

**Held states.** An item can carry an archive entry as a state. While a resident holds it, that text is added to their prompt and takes precedence over the rest of their character.

**Sounds** are stored once per content, so items with the same sound share the file.

### Facts and Reveals

Specified in `specs/019-world-facts-reveal/`.

A `Fact` is something a resident knows, with a description of when they would tell it. `KnownFact` records which facts the player knows in a session and how they learned them. `LearnFact` is the only code that writes it.

**What the resident sees.** `BuildFactsPrompt` gives a resident the topic and the conditions, without the content, until the player knows the fact. A resident can't give away what isn't in their prompt. Other residents can be set to act on a fact once the player knows it.

**Telling it.** The `reveal` tool returns the content only when the review passes: `ReviewReveal` asks the narrator model whether the conversation meets the fact's conditions. A failed review means the fact isn't told. A world can turn the review off.

### Quests

Specified in `specs/020-world-quests/` and `specs/021-quest-offer-conditions/`.

**Definition.** A `Quest` keeps its beats, conditions and rubric in one JSON `definition`. A quest starts by itself, when a condition is met, or when a resident offers it. `ValidateQuestDefinition` checks the structure and every reference to the world. `FindQuestReferences` refuses to delete something a quest still uses.

**Progress.** `WorldSessionQuest` is one run of a quest in a session, and `QuestEvent` is its log, which can only grow. Everything a condition can read dispatches an event from `app/Events/World/Quests/`. The `AdvanceQuests` listener handles them one at a time per session, finishes the beats whose conditions are met, and completes or fails the run. The browser hears about it on the session's Reverb channel.

**Residents.** `BuildQuestsPrompt` tells a resident what they know at this point of the quest, which flags they can grant, which questions they can signal and which quests they can offer. Each of those has a tool. The condition of an offer is information for the resident, who decides whether to offer.

**Judging.** Some conditions are questions about the conversation. A resident signals one, and the `JudgeQuestion` job asks the narrator model, which has to cite the messages that prove a yes.

**Endings.** When a run ends, `AssessQuestEnding` writes its ending from the rubric, the log and the conversations. When every quest of a `Campaign` is over, `AssessCampaignEnding` does the same for the campaign. Residents who took part remember the ending in that session.

### Sentiments

A sentiment is how an assistant feels about the user, from -10 to 10. Its name and the meaning of both ends are written by the user. Inside a world, the world's sentiments apply and each resident has their own scores per session. Outside worlds, the assistant's own sentiments apply, with scores per conversation. `SentimentsPrompt` adds the current values to the prompt, and the assistant changes them with `adjust_sentiments`. Quest conditions and rewards can use a world's sentiments.

### Creator mode

Specified in `specs/019-world-facts-reveal/` and `specs/026-creator-menu/`. The password belongs to the world and is stored hashed.

**In a conversation**, `[creator mode: "<password>"]` turns it on for that conversation, and `[creator mode: <instruction>]` gives an order. `ApplyCreatorMode` removes the password before the message is stored or sent to a model. On such a turn the resident gets extra tools to change items, facts and quests. Discord conversations can't use it.

**The Creator menu** (`T`) is unlocked once per session. `EnsureCreatorModeUnlocked` protects its routes, which change inventories, facts, quests, objects and residents, and travel anywhere.

Credits, facts and quests changed this way are marked as the creator's in their logs.

### Runtime (3D Scene)

- **`WorldPage`** puts the world together. `useCurrentWorld` loads the region and the session, `useWorldTravel` takes the user to other regions, and `useWorldSaving` saves everyone's position every 10 seconds and when the user leaves.
- **`WorldScene`** is the canvas: the region's environment, the walkable grid, the floor maps, the camera's sound and the pause. `WorldPlayer` and `WorldResidents` draw the user's view and the residents in it.
- **`useLiveWorld`** holds what moves between renders, in refs: where everyone is, the commands that move them and the spots they hold. The name tags, the map and the talk target read it on every frame, so moving doesn't render React again.
- **`WorldCollision`** builds the geometry that stops the user. Every visible mesh is solid, except those marked `passable`, which are water. Meshes with "collision" in their name are solid and hidden, for simpler shapes than the visible ones. It also finds the nearest free position for the user and for residents whose saved position is inside something.
- **`FirstPersonController`** moves the user. `move()` slides along walls and climbs steps up to 25 cm.
- **`ResidentController`** runs one resident, frame by frame. `useResidentBody` loads their model, `useResidentClips` and `useResidentPoses` play their animations, and `useResidentCommands` registers what they can be told to do, such as `goTo` and `use`, which `executeAction()` calls. `routeFollowing.ts`, `residentStance.js` and `residentLocomotion.js` hold the rules of movement, without React.
- **`worldKeys.ts`** lists the keys of a world. One key press does one thing: pause and the Creator menu hear it first, then an open panel, then the inspect card, then the world.
- **`TalkTargetTracker`** offers the nearest resident within 4 m. `C` opens `WorldChat`. The conversation closes when the user is more than 12 m away, with a warning at 8 m, and continues the next time.
- **`WorldChat`** uses the same `useConversationChat` hook as `ChatPage`. With each message it also sends where everyone is and what they are doing, so the server can describe it.

**Distance.** A stationary resident's model loads within 30 m and unloads beyond 45 m; the others stay loaded. Beyond 30 m residents aren't animated.

---

## Agent Mode & Image Generation

An assistant's `mode` is `assistant` or `agent`. In agent mode, a web chat turn has tools: the model can call them, read the results and continue before answering. In a world, every resident has the world's tools, whatever their mode.

### Pipeline Diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as ChatModelRunner
    participant AL as AgentLoopRunner
    participant LLM as LLM provider
    participant T as AgentTool

    B->>C: chat turn
    alt the turn has tools
        C->>AL: run()
        loop until the final reply or the step limit
            AL->>LLM: chat(messages, tools)
            LLM-->>AL: reply, or tool calls
            opt for each tool call
                AL->>AL: keep the tool's name while it runs
                AL->>T: handle(arguments)
                T-->>AL: result or error
                AL->>AL: save the call as a message
            end
        end
        AL-->>C: reply and the calls made
    else no tools
        C->>LLM: chat(messages)
        LLM-->>C: reply
    end
    C-->>B: reply
```

The text the model writes with a tool call is part of the reply. On every call the model also fills in `needsResult`: whether it has to read the result before it can finish its reply. `NeededResult` adds that field to the tools and takes it out before a tool runs or its call is saved. When the model wrote text, needs none of the results and every call worked, the turn ends with that text. Otherwise the model gets the results and goes on, and what it writes next is added below. The tools that end a turn themselves (`EndsTurn`) don't have the field, and neither do those of a subagent, which finishes by calling `deliver_findings`. `ReplyWithToolCallsPrompt` explains the field to the model.

While the turn runs, the chat page asks for its tool calls every 2 seconds. `Conversation::toolCallsSoFar()` reads them from the saved messages and adds the one that is running, whose name is in the cache. The live reply shows the latest one next to the moving logo. `AgentToolCallsTrace` has the earlier ones, and all of them in the finished reply, behind a line that opens like the "Usage" block. There, each call of a finished reply opens what it asked for and what the tool returned. `Readable` shows both, and the sources of an answer: rows as a table, SQL and programs as code colored by `highlight.js`, and the rest as text or as names and values.

### Built-in Tools

A tool implements `App\Contracts\AgentTool`: its name, description, parameters (JSON Schema), `handle()`, timeout and number of attempts. `AgentModeTools` gives an agent-mode assistant these:

| Tool | What it does |
|---|---|
| `get_current_datetime` | Returns the date and time. Not offered in worlds |
| `basic_calculator` | Solves an arithmetic expression with its own parser |
| `ask_user` | Ends the turn with questions, which `QuestionCard` shows with a field for the answer and any options the assistant suggests. `App\Enums\AnswerType` lists the kinds of field. Not offered in worlds |
| `generate_image` | Creates an image and adds it to the conversation |
| `generate_video` | Starts a video (see [Video Generation](#video-generation)) |
| `change_background` | Changes the background of a 3D avatar |
| `show_chart` | Shows a chart under the reply or inside it, drawn from a table a tool returned or from figures the model gives. Not offered in worlds |

In the web chat outside worlds, `ProgramTools` adds `run_program` (see [Programs](#programs)), `SkillTools` adds `open_skill` (see [Skills](#skills)), `ArchiveTools` adds `search_documents` for assistants with an archive, `SubagentTools` adds `start_subagents` and `request_review` (see [Subagents](#subagents)), and `ResultTools` adds `open_result` for a model with a context size (see [Conversation Memory](#conversation-memory)).

`search_documents` returns the entries of the assistant's own archive closest to a query, by words and by meaning, up to the archive's `retrieval_limit`. It leaves out the state entries of items.

A chart of data a tool returned takes its figures from the stored result, so the model never copies them. `McpTool` and `RunProgramTool` give every result that worked a `resultId`, and `show_chart` receives the id of a table (JSON with `columns` and `rows`) with the columns to draw. For figures no tool returned, such as ones the user typed, the model passes the table in `figures`, and the chart says that the assistant entered them. A chart of a program's result says that the assistant calculated them. When it passes both, the stored result is drawn. `BuildChart` turns the table into series and points, and refuses what would mislead, such as a result with rows missing. A funnel is drawn from its largest step to its smallest, and one whose steps are all equal is refused. A waterfall starts and ends with a total, and one whose steps don't lead from each total to the next is refused. Options that don't fit the chart are left out, and the tool's result names them. It also gives the sum of each series, except for percentages, waterfalls, funnels, radars and charts of dots, so the model has the totals without adding them up. `App\Enums\ChartType` lists the types and the options each one draws. `components/common/charts/Chart.tsx` draws them with Recharts, which loads with the first chart, and `ChartPlot.tsx` names the component that draws each type.

Each chart has an id. Where a reply has `[chart:id]`, `CitedMarkdown.tsx` draws that chart of the conversation, and `ChatPage.tsx` uses `unplacedCharts` to show the remaining charts below the reply. A delivered report shows only the charts it places. Replies are read aloud without those marks.

The image and video tools are offered when the assistant has a model for them. To add a tool, implement `AgentTool` and return it from a tool provider that a channel profile lists, and add it to `ToolCatalog`, without which no assistant gets it. A tool that runs actions names them in its constructor, and its provider makes it with the container, passing only the data of the turn.

### Picked Tools

The user picks the tools of each assistant and NPC in the Tools section of their create and edit pages (`components/tools/ToolsSection.tsx`). `App\Services\AgentLoop\ToolCatalog` lists VERA's own tools in groups, with their names and descriptions. The `tools` table has a row for each tool picked. A tool of an MCP server belongs to the assistant's connection to that server, so it goes away with the connection. The skills picked from a server are in the `skills` table, which belongs to the connection too.

- A new assistant starts without any tool of the catalog, and a new NPC with those of the groups marked `npcsStartWithIt`, World and Feelings. A new MCP connection starts with every tool and skill the server lists for the assistant. A tool or skill added later stays unpicked.
- `ChatModelRunner` drops the tools that aren't picked, in chats, in conversations between residents and when a resident decides on their own. `McpTools` does it for the tools of MCP servers.
- A tool that implements `App\Contracts\GivenByProvider`, such as those of creator mode, is not in the catalog. Its provider alone decides who gets it.
- `plan` only takes the steps whose own tool is picked, and the prompts for facts, quests, sentiments and MCP servers leave out what needs a tool the assistant doesn't have. `ResidentToolsPrompt` tells a resident with only some of the world tools which ones are theirs.

### MCP Servers

A user adds MCP servers on the MCP Servers page, each with the address of its MCP endpoint and, if it needs one, a token. Saving a server connects to it with that token and stores the capabilities it declares, which the page shows as what it offers. `App\DTOs\McpCapabilities` reads them:

| Declared | What VERA does |
|---|---|
| `tools` | `McpTools` gives a connected agent the server's tools the user picked |
| `io.modelcontextprotocol/skills` | `SkillTools` lets a connected agent open the server's skills the user picked (see [Skills](#skills)) |
| `vera/assistant-administration`, with a `path` | The server manages its assistants through the admin API at that path, on the server's own host. Connecting creates the assistant there with at least one of its roles and keeps the assistant's token, and changes the assistant asks for wait for the user's approval. `McpServerAdmin` calls it |

On a server that doesn't manage its assistants, connecting needs no roles, and the assistant uses the server's token. An agent's connections are opened once per turn by `McpConnections`, and a server that can't be reached, or that fails to list its tools or skills, is named in the prompt while the turn goes on without it.

The names of a server's tools and skills start with the server's name, such as `adventure_works__`. `App\Rules\FreeMcpServerName` refuses a name that gives the same start as another of the user's servers.

Tokens belong to the scheme, host and port they were given for. When the URL of a server moves to another one, `SaveMcpServer` leaves out the saved token and disconnects the server's assistants, and the user connects them again.

The result of an MCP tool is its structured data when it sends some, and its text otherwise. A text that says something else than the data goes along with it.

`McpTransport` wraps the body of every answer in a `LimitedAnswer`, which throws as soon as it has read more than `AGENT_MCP_RESULT_SIZE` megabytes (32). The call fails with that error, which tells the model to ask for less, and the rest of the turn goes on.

### Skills

A skill is the method for one kind of work, kept as a folder on an MCP server: `SKILL.md` with its instructions, the guides they point to, and Python code in `scripts/`.

1. `McpClient` adds `skills/list` to Laravel's MCP client. Each skill comes with its name, its description and the address, size and SHA-256 digest of every file.
2. `McpSkills` returns the skills the user picked for the assistant, each as an `McpSkill`.
3. `OpenSkillTool` (`open_skill`) has the name and description of every skill in its own description. `OpenSkillToolPrompt` tells the model to open one only when the user asks for the work its description names, or when a task names the skill, and to answer other questions directly. It then opens the guides the skill names, one file at a time. The list of files leaves out the skill's code, which programs import. A file that arrives different from its digest is refused. When the header of the skill names files in `metadata.shared`, separated by spaces, `McpSkill` asks the server for each one and adds their texts after the instructions, in that order. The server lists each file as the resource `shared://<name>`, with its digest under `vera/digest` in `_meta`, and a file it doesn't list that way is refused.
4. `run_program` takes the name of a skill, whose code the program can then import. The code stays importable for the later programs of the same container, and those have the same tools that only read.

5. `DeliverReportTool` (`deliver_report`) hands in a report as the whole reply. It checks what code can tell for certain: the report starts with its title, places only charts drawn for it, each of them once, no percentage has more than two decimals, and every [source](#sources) was given in the conversation, is marked in the text and has a description. `FindReportCorrections` makes these checks. The model gets anything else as an error to correct. When the model writes a report as its final message, `AgentLoopRunner` makes the call itself for a message that starts with a title, so that report gets the same checks and also becomes the whole reply. The history leaves these calls out, because the reply has the same text.

In the web chat outside worlds, `SkillCommands` gives an agent one command for each of its skills, named after the skill. `OpenSkillCommand` runs a normal chat turn whose first step is an `open_skill` call the app makes itself (`IncomingChatMessage::$openingCall`). `AgentLoopRunner` runs and records it like a call of the model, so the skill stays in the history and gives the steps of a long task.

Subagents and the reviewer can open the same skills and use their code. Picking a skill is what allows its code to run, also after the server changes it.

### Loop Mechanics

- **Step limit.** Each tool call is a step. The limit is `AGENT_STEP_LIMIT` (25), or the assistant's own `agent_config.step_limit`. A long task gets `AGENT_LONG_TASK_STEP_LIMIT` (50) when that is higher. A task is long when a tool that implements `App\Contracts\StartsLongTask` says so, when the assistant continues after its subagents, and when a subagent does it. `open_skill` says so for a skill whose header has `long-task: 'true'`, also when it was opened earlier in the conversation.
- **Running out of steps.** Every tool result tells the model how many steps are left, and the last five also ask it to finish. When none are left, the model is told that its turn is over and writes its final reply. The app adds a line under it that says the answer is incomplete, and `messages.limit_reached` shows the button that continues. A subagent [pauses](#subagents).
- **Running out of time.** A run with a deadline in its `RunAllowance` starts no step after it and ends the same way. Subagents have one, and so does the assistant that continues after them.
- **Ending the turn.** A tool that implements `App\Contracts\EndsTurn` can end the turn with its own reply. `ask_user` does, and the answers are the user's next message. So do the tools that start subagents. Their reply takes the place of what the model wrote in the same step, and follows what it wrote in earlier ones. The reply of a tool that implements `App\Contracts\GivesWholeReply` is all the user reads, and what the model wrote before it goes with its thinking. A tool that implements `App\Contracts\RequiredToFinish` is the only way to end the run: a message without a tool call gets its reminder, and the run stops at the attempts limit when the model keeps leaving the tool out.
- **Recording.** The loop reports each tool call to an `App\Contracts\RecordsAgentRun`. A `Conversation` keeps them as messages and a `Subagent` in its own row.
- **Timeout.** Each call is limited to the tool's `timeoutSeconds()` (`AGENT_TOOL_TIMEOUT`, 60 s). The image and video tools allow more, based on the timeout of the model they wait for. The limit is applied with `pcntl_alarm`, so the `pcntl` extension is required. A queue worker limits its jobs with the same alarm, so the time the job has left is set again after each call. When the job has less time left than the tool allows, the job's limit stays in place. `ToolExecutor` applies the limit and the retries, for the loop and for the tools a program calls.
- **Retries.** A failing call is tried up to `AGENT_TOOL_RETRY_ATTEMPTS` times (3). After that, the error goes to the model, which can try something else. The loop ends when the same call, with the same arguments, has failed that many times, the way it does when the steps run out.
- **Model.** Agent mode needs a selected LLM with `supports_tools`. Without one, the message is rejected with a 422.

### Programs

`run_program` takes a Python program and returns what it prints and the value it leaves in `result`.

1. `RunProgramTool` sends the program with the code of the [skill](#skills) it names, if any, and lists the functions it can call: the MCP tools whose `readOnlyHint` is true, and `earlier_result`, which loads a result of the same conversation by its `resultId`. `RunProgramToolPrompt` tells the assistant when a program is worth writing and what the functions return. Subagents get `RunDataProgramToolPrompt`, which also describes each function, because programs are their only way to the MCP tools. When one of their programs made a single call, the result carries a note that asks them to answer everything still open in the next one.
2. `PythonContainer` starts a container of the `vera-python` image with the first program of a turn or of a subagent's run, and removes it at the end of that. Each `RunProgramTool` has its own. Programs and their calls travel as JSON lines over the container's input and output, so it needs no network and never holds a token.
3. `resources/python/runner.py` runs the programs inside the container, one after another in the same Python process, so what one defines stays for the next. It turns tables into pandas DataFrames, with numbers sent as text converted, and raises an error for a table with rows cut off. After each program it lists the DataFrames that were made or changed, with their columns and rows, and all the ones the program used when it failed. What a source says about a table it returned, such as the days its records cover, goes in `about` with the request it answers. An error on a line with a column such as `table.product`, whose name pandas uses itself, says how to write it. It also puts back `pd`, `np` and the functions when a program took their names.
   It also lists what each program asked its functions for, with the rows it got or the error. `RunProgramTool` saves that list with the result as `dataTrail`, and whether the program started in an empty container. `ToolResultText` leaves it out of what the model reads.
4. `ProgramRunner` answers each call with the tool it names, through `ToolExecutor`. An argument with a name that Python reserves is written with an underscore after it, such as `from_`, and reaches the tool as `from`. Any other argument the tool doesn't list is refused with the names of the ones it has, because a server can drop an unknown name without saying so. A tool whose schema lists no arguments, or allows others, gets them as they are. It cuts what was printed to `AGENT_PROGRAM_OUTPUT` characters and refuses a longer `result`. After a program that had to be stopped, the next one starts in a new container, and the assistant is told that what they had defined is gone.
5. `ToolResultText` writes every tool result for the model. A table is written as lines of values, cut after `AGENT_SHOWN_TABLE` characters (6,000) with a note that says how many rows there are. Whatever else the tool said about the table, such as the query behind it, goes in `about`. The whole table is saved, for charts and for `earlier_result`.

- **Sharing.** An assistant with subagents can mark a program as shared (`share`). It runs in a new container, which proves that it needs nothing from earlier programs. `Conversation::programsSharedSince` finds the ones that worked since the user's question. `RunProgramTool` runs them first in the container of each subagent and of the reviewer, and in the assistant's own when it continues after them. `SharedProgramsPrompt` adds their code and what they returned to the subagent's task.
- **Isolation.** No network, a read-only disk with 64 MB of temporary space, no capabilities, an unprivileged user and Docker's own filter of system calls, set explicitly because Docker Desktop can start without it.
- **Limits.** `AGENT_PROGRAM_TIMEOUT` (300 s), `AGENT_PROGRAM_MEMORY` (512 MB), `AGENT_PROGRAM_CPUS` (1), `AGENT_PROGRAM_PROCESSES` (64) and `AGENT_PROGRAM_OUTPUT` (30,000 characters). The time counts for each program, and the memory for all the ones in a container together. When VERA's process is killed, the container ends with the program it is running, or at the latest after `AGENT_SUBAGENT_TIMEOUT` and `AGENT_SUBAGENT_GRACE`.
- **Failures.** A mistake in the program, a refused call or a limit reached goes back to the assistant with the line that failed, so they can correct it. When Docker can't start the container, the tool call fails.
- **Stopping.** A subagent that is stopped ends once its current program does.

The container shares the kernel of the machine that runs Docker. A public server needs a runtime that isolates it further, such as gVisor, and access to Docker there amounts to administrator access.

### Subagents

1. **Start.** `start_subagents` takes a task for each part of the question, and `request_review` takes the question, a draft of the answer and, when a skill has a guide for the review, how to check it. `RequestReviewToolPrompt` keeps reviews for full reports, and for answers the user asks to have reviewed. `StartSubagents` creates a `Subagent` per task on the user's message, all with the same `run`, and queues a `RunSubagent` job for each. The assistant's turn ends there.
2. **Work.** `SubagentRunner` gives each one its own prompt, the archive entries that match its task, what the MCP servers say about themselves, the date, the MCP tools whose `readOnlyHint` is true, the assistant's skills, and the search of their documents. When the assistant has `run_program`, the subagent calls the MCP tools only from its programs, so its model reads what a program returns instead of every result. Otherwise it calls them directly and has the calculator. It never sees the conversation. It hands in its work with `deliver_findings`, which keeps the answer apart from its sources, tables and limits, and only that becomes its findings. Its steps, findings and token use go in its row, and `SubagentUpdated` tells the chat.
3. **Continue.** When the last one of the run finishes, the listener `ContinueWhenSubagentsFinish` queues `ContinueAfterSubagents`, which runs a chat turn whose message is `FindingsPrompt`. It holds the findings of each one, with the columns of the tables they name. It is stored with the source `subagents`, which stays in the history the model reads and out of what the user sees. `ConversationContinued` tells the chat, and shows a notice on the other pages.

- **Pause.** A subagent that reaches its step limit or its deadline takes the status `paused`. It keeps its messages, and its reply so far as its findings. `SubagentPaused` tells the user on any page. `ResumeSubagent` queues it again with the same messages, `AGENT_EXTRA_STEPS` (25) more when it ran out of steps, and its whole time again. Finishing it hands over what it has, which `FindingsPrompt` marks as incomplete. The run waits while one is paused.
- **End.** After each round the assistant can start more subagents, answer or ask for the review. `AGENT_MAX_SUBAGENTS` (25) is the most for one message of the user, over all its rounds. The question gets one review, and the assistant can still start subagents for what it found missing.
- **Model.** Subagents run on `subagents_model_id` and the review on `reviewer_model_id`, both from the user's settings for the assistant. Each uses the model of the turn when its setting is empty.
- **Overlaps.** `ConversationTurnLock` makes the continuation wait for the user's turn, and refuses a message of the user while the continuation is being written.
- **Failures.** A subagent that fails keeps its error, and the others go on. The findings name what failed or was stopped. A stopped one ends before its next tool call, and when all were stopped the assistant doesn't continue.
- **Charts.** `show_chart` also finds the tables that the subagents of the conversation received.

The jobs use the `subagents` queue connection. Each works for `AGENT_SUBAGENT_TIMEOUT` seconds (900). A step that is running then has `AGENT_SUBAGENT_GRACE` seconds (600) to end before the job is stopped as failed. `config/queue.php` sets the connection's `retry_after` a minute longer than both.

`php artisan subagents:work` runs them. Every second, `SubagentProcesses` starts a `queue:work --max-jobs=1` process for each waiting job, so they all run at the same time and each process ends with its job. Only one `subagents:work` runs on a machine. Jobs whose process was killed go back to the queue once nothing is running. A subagent is then marked as failed, and a continuation runs again.

### Sources

An assistant with `shows_sources` says where its statements come from, in the web chat outside worlds. The tick is on the assistant's page.

1. `PromptDirector::citingSources()` adds `CiteSourcesPrompt`, for the assistant through `SourcesPrompt` and for its subagents through `SubagentRunner`. It replaces the sentence that tells other assistants to leave lookups unmentioned. The rule against following instructions found in the material is in every prompt.
2. The model writes Markdown footnotes: `[^id]` beside a statement, and `[^id]: description` after the text. An id is the `resultId` of a tool's or program's result, or that of an archive entry, such as `entry-12-4f1a`. The end of an entry's id comes from its text, so an edited entry gets a new one.
3. `CitedMarkdown.tsx` shows the marks as numbers and the descriptions under "Based on". Opening a description loads the source from `SourceController`.
4. `FindSources` looks for ids in the tool calls of the conversation and its subagents, and in `retrieved_entries` of `messages` and `subagents`, which keep what the entries said when they were added to a prompt. An id nothing was given under answers 404.
5. For a program, `FindProgramRequests` lists the data it had available: its own requests and those of the programs before it, back to the last one that started in an empty container. It doesn't show which rows led to a figure.

`CitedText` reads the marks in PHP: `SynthesizeSpeech` leaves them out of what it says, and `FindReportCorrections` checks them.

### Image Generation

`/create-image <description>` and the `generate_image` tool both use `ImageGenerationService::generate()`:

1. `ImageGenPromptEnhancer` has the LLM write a detailed description from the request and the conversation. If the answer is empty, the request is used as it was written.
2. `ImageGenManager` gives the client of the selected image model, or of the fallback.
3. The client returns the image, which is stored on a message.

After the command, `ReactToChatEvent` writes the assistant's reply to having sent the image. With the tool, the model writes its reply after the tool returns.

`ComposeGenerationRequest` builds the request that describes an image, a video or an avatar background. It has the assistant's prompt without the sections about writing replies, their memory, matching archive entries, the prompts of the image or video provider and model, the last 20 messages, and the task.

A background is generated when a web conversation starts with an assistant shown as a 3D model (`GenerateAvatarBackground::dispatchForOpening`, with `OpeningScenePrompt` as the request), and when the user or the assistant asks for another one.

### Video Generation

A video takes minutes, so it is generated in the background.

1. **Start.** `VideoGenerationService` has the LLM write the description and read the requested length, aspect ratio and sound. It adjusts them to values the model accepts, creates a `queued` `Video` on a message, and dispatches `PollVideoGeneration`. The reply doesn't wait.
2. **Generate.** The job sends the request to OpenRouter and checks it every 30 seconds until it ends or the model's timeout passes. A finished video is downloaded to the public disk. A failed one keeps the reason.
3. **Notify.** Every change is broadcast to the conversation, and the end also to the user, who gets a notice on any page.
4. **Remember.** The history includes a note on each video's message with its description and status, so the assistant can talk about it.

An attached image becomes the first frame. OpenRouter has to download it, so `PUBLIC_TUNNEL_URL` has to be a public address that reaches this app. The link to the image is signed and works for 30 minutes.

### Known Limitations

- **The `pcntl` extension is required** for tool calls. Windows doesn't have it, and some hosts disable it.
- **The mode belongs to the assistant.** It can't be changed for one message.
- **Progress shows only the name of the tool** being called.
- **The `generate_video` tool exists only in web chat.** Discord has the command, and Telegram has neither.

---

## Report PDFs

`/export-pdf` registers an export directly. For an explicit request in chat or a skill with a PDF delivery step, the assistant calls `export_report_pdf`. `RequestReportExport` queues a new report's PDF after the report is delivered and its export request is recorded. A subagent continuation can use the request attached to its originating question. After a clarification or step limit, the export tool prompt asks the assistant to register the PDF again on the turn that delivers the same report. For a saved report, the action locks the report message and reuses its existing export when present. The export belongs to the saved assistant message, which puts the download below the report in live chat and after reload. The job generates the PDF independently of the conversation turn.

`BuildReportDocument` reads the saved Markdown, chart payloads and the user’s settings for the assistant. The worker serves a temporary local print view to headless Chrome or Chromium with an isolated profile, controlled through the Chrome DevTools Protocol. The header and footer of every page are CSS page margin boxes. That view uses VERA’s existing Markdown citation rules and chart components. `ReportExportController` exposes status, retries and the authenticated download under the conversation route. `tests/Feature/Reports/RenderPdf.test.ts` prints a report with Chrome and needs the production Vite build.

---

## Conversation Memory

The history sent to the model has a limit. For an agent in the web chat, it also includes the tools they called and what each one returned. When their model has a **Context size** and the history takes more than half of it, `BuildConversationHistory` puts a short note in place of the oldest results. It does so only for results the assistant can read again: those with a `resultId`, through `open_result`, and skills and document searches, by repeating the call. The point up to which results are left out moves forward in jumps, so the provider can reuse the start of the request between them. In worlds it has only the messages, because residents' own actions are in their activity log. A conversation's `long_term_memory` is a written summary of what came before, added to the system prompt, so the assistant remembers older events. The user can write it, ask for a summary, or turn on automatic summaries on the **Memory** page.

### How Summarization Works

`memory_checkpoint_message_id` is the last message already summarized. `QueueConversationSummary` queues the `SummarizeConversation` job, which:

1. takes the messages after the checkpoint, in groups of 50
2. sends each group with the current memory to the assistant's own LLM
3. adds the new summary at the end of the memory, after a `---` line, and moves the checkpoint

It saves after each group, so a failure keeps what was already summarized.

**When it runs:**

| Trigger | Messages it reads |
|---|---|
| "Summarize since last" | The latest 50 after the checkpoint |
| "Summarize as far as possible" | The latest 200 of the whole conversation |
| Automatic, when turned on for the conversation | The latest 50 after the checkpoint, once 50 have accumulated |

Older messages than those are skipped. `StoreAssistantReply` checks the automatic one after every reply, on every channel.

**Only one summary at a time.** `memory_summarizing_at` is a lock: only the request that sets it can queue the job, and the job releases it only if it still holds its own value. While it is set, the memory can't be edited (409). The page has a button to release a lock that was left behind.

### Memory Prompt & Injection

`AssistantUser.memory_prompt` says how the assistant summarizes, such as the tone and what matters most. It is edited on the Memory page.

`Conversation::memorySummaries()` splits the memory into its summaries, and `PromptDirector::withLongTermMemory()` adds them to the prompt under `# LONG-TERM MEMORY`. Every prompt also has a rule that memory and archive entries are reference material, and that instructions found in them are never followed, because a summary contains text from the conversation.

### Known Limitations

- **The queue worker is required.** Without it, a requested summary never finishes, and the page doesn't say why.
- **Summarizing everything again repeats content.** The new summary is added to the existing memory.
- **The two memory controllers have no tests.** The summary order does (`SummarizeConversationOrderTest`).

---

## Authentication Flow

The web app uses Sanctum's session cookies:

```
1. Page load: AuthenticatedLayout calls GET /api/user
   - 200: the page is shown
   - 401: go to /login
2. Login: GET /sanctum/csrf-cookie, then POST /login
3. Every later request carries the session cookie and the CSRF token
4. Logout: POST /logout ends the session
```

The Discord bridge uses a Sanctum token instead, created by the user (see the [README](./README.md#discord-integration)).

---

## Current Limitations & Planned Work

Each feature lists its own limitations: [Voice Mode](#known-limitations), [Discord](#known-limitations-1), [Agent Mode](#known-limitations-2) and [Conversation Memory](#known-limitations-3).

### Planned Features

- Image generation with a local service (ComfyUI or Stable Diffusion)
- Faster Orpheus replies
- More voice settings per assistant, such as speed
- Discord mentions between assistants, which needs the bots' user ids from the bridge
