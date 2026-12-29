# Deployment and operations

This page shows the processes VERA needs. The repository has no deployment configuration, so where they run is up to each installation. Its only Docker file, in `resources/python`, is the image that the assistants' programs run in.

## Runtime topology

```mermaid
flowchart TB
    browser["User browser - built Vite assets, session cookie, WebGL, microphone"]
    web["Web ingress and PHP runtime - Laravel HTTP application"]
    queueWorker["Laravel queue worker"]
    telegramWorker["Long-running Artisan process - services:telegram"]
    reverb["Reverb - WebSocket server for live updates"]
    discordBridge["External node-discord-api process"]

    db[("PostgreSQL with pgvector - app data, sessions, cache, queue, failed jobs")]
    publicStorage[("Public files - VRM, GLB, images, videos, tracks, backgrounds")]
    privateStorage[("Private files - emotion sources, voice detection modules")]
    secrets["Environment and encrypted provider keys"]

    llm["LLM services"]
    ollama["Ollama embeddings"]
    whisper["whisper.cpp STT"]
    tts["TTS services"]
    imageGen["Image and video generation services"]
    telegram["Telegram Bot API"]
    discord["Discord Gateway and API"]

    browser <--> web
    web <--> db
    web <--> publicStorage
    privateStorage --> web
    web --> llm
    web --> ollama
    web --> whisper
    web --> tts
    web --> imageGen
    secrets --> web

    db --> queueWorker
    queueWorker --> db
    queueWorker --> ollama
    queueWorker --> llm
    queueWorker --> imageGen
    queueWorker --> publicStorage
    secrets --> queueWorker

    telegramWorker <--> telegram
    telegramWorker --> db
    telegramWorker --> llm
    telegramWorker --> ollama
    secrets --> telegramWorker

    discord <--> discordBridge
    discordBridge <--> web
    secrets --> discordBridge
    web --> reverb
    queueWorker --> reverb
    reverb -.-> browser
    queueWorker --> discordBridge

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef async fill:#fef3c7,stroke:#d97706,color:#451a03
    classDef store fill:#dcfce7,stroke:#16a34a,color:#052e16
    classDef external fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    class browser client
    class web,secrets core
    class queueWorker,telegramWorker,reverb async
    class db,publicStorage,privateStorage store
    class discordBridge,llm,ollama,whisper,tts,imageGen,telegram,discord external
```

### What has to run

- **The web application** serves Laravel and the built front end. `php artisan storage:link` makes the public files reachable.
- **A queue worker** runs the jobs below. Queue, sessions and cache use the database in `.env.example`.
- **`php artisan subagents:work`** runs the subagents, each in a process of its own.
- **Reverb** sends live updates to the browser.
- **`php artisan services:telegram`**, when Telegram is used.
- **Docker**, with the `vera-python` image built, when assistants run programs. The web application and `subagents:work` both start containers.
- **`node-discord-api`**, when Discord is used, with the same shared secret as this application.
- **The AI services**, local or remote.

Nothing uses Laravel's scheduler.

## Queued jobs

| Job | What it does | Tries | Time limit |
|---|---|---|---|
| `DraftDocumentEntries` | Drafts entries from a part of a document | 1 | 180 s |
| `EmbedArchiveEntry` | Gets the vector of an archive entry or a draft | 3, 10 s apart | Default |
| `SummarizeConversation` | Writes a conversation summary | 3, 10 s apart | 180 s |
| `GenerateAvatarBackground` | Creates the two background images | 1 | 180 s |
| `PollVideoGeneration` | Starts a video, then checks it every 30 s | Until the model's timeout | Default |
| `JudgeQuestion` | Answers a quest question about a conversation | Default | 120 s |
| `AssessQuestEnding`, `AssessCampaignEnding` | Write an ending | 3, 10 s apart | 180 s |
| `GiveQuestReward` | Gives the rewards of a quest | 3, 10 s apart | 180 s |
| `DeliverVideoToDiscord` | Sends a finished video to Discord | 6, from 10 s to 5 min apart | 200 s |
| `RunSubagent` | Runs a subagent, on the `subagents` connection | 1 | `AGENT_SUBAGENT_TIMEOUT` and `AGENT_SUBAGENT_GRACE`, 1500 s |
| `ContinueAfterSubagents` | Has the assistant answer from what the subagents found, on the `subagents` connection | 1, after waiting for the user's turn | `AGENT_SUBAGENT_TIMEOUT` and `AGENT_SUBAGENT_GRACE`, 1500 s |

`DB_QUEUE_RETRY_AFTER` has to be longer than the longest time limit, or the queue starts a job again while it is still running. `.env.example` sets 240. The `subagents` connection has its own, a minute longer than `AGENT_SUBAGENT_TIMEOUT` and `AGENT_SUBAGENT_GRACE` together.

When a job fails for the last time, it goes to `failed_jobs` and cleans up what it left open: a summary releases its lock, a video is marked as failed with the reason, and a background request is closed.

## When a request fails

```mermaid
stateDiagram-v2
    [*] --> Request
    Request --> Unauthorized: No session, or not the user's record
    Request --> Invalid: Invalid input, or a model without tool support
    Request --> ProviderCall: Valid and authorized
    ProviderCall --> Persisted: Provider succeeds
    ProviderCall --> BadGateway: AI service fails
    ProviderCall --> TextFallback: Voice message fails after the LLM reply
    TextFallback --> Persisted
    Persisted --> ClientRetryCheck
    BadGateway --> ClientRetryCheck
    ClientRetryCheck --> Request: Error text matches and attempt below 3
    ClientRetryCheck --> Delivered: Success
    ClientRetryCheck --> Failed: Other error, or third attempt
    Unauthorized --> [*]
    Invalid --> [*]
    Delivered --> [*]
    Failed --> [*]
```

The browser sends a chat request again after 2 seconds, up to three attempts in all, when the text of the error contains `timeout`, `execution time`, `502` or `504`. The status code alone doesn't cause a retry. Every attempt has the same `requestId`, so the message runs once: a repeated request waits for the reply being written or gets the one already given, and one that failed runs again with the same saved copy of the message.

## When a tool fails

```mermaid
stateDiagram-v2
    [*] --> AskModel
    AskModel --> Final: No tool calls
    AskModel --> Execute: Tool call returned
    Execute --> AskModel: Tool succeeds and result appended
    Execute --> Execute: Attempt fails and tool retries remain
    Execute --> AskModel: Tool exhausts retries but consecutive failure limit not reached
    Execute --> GracefulFailure: Consecutive failures reach configured limit
    AskModel --> FinalSummary: Step limit reached
    Final --> [*]
    GracefulFailure --> [*]
    FinalSummary --> [*]
```

The time limit of a tool needs the PHP `pcntl` extension. Each call is saved as a message with the role `tool_call`, which the chat doesn't show.

## When a channel fails

- **Telegram.** When the Telegram API fails, the command waits, for as long as Telegram asks when it says so, and continues. An error in one message doesn't stop the others. A reply that fails with formatting is sent again as plain text.
- **Discord.** When the service can't be reached, the Discord page shows an error. When a message fails, the service gets an HTTP error and decides whether to try again.
- **Voice messages.** When the audio fails, the text is sent with the audio's error.
- **Backgrounds.** A background that fails doesn't affect the reply.

---

[Previous](06-avatar-and-world.md) · [Index](README.md) · [Next: Known gaps](08-code-grounded-caveats.md)
