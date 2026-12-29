# Conversation runtime

This page follows a message from the browser, then shows the commands and what differs in Discord and Telegram. Every channel sends only the new message, and the server reads the history from the database.

## End-to-end browser conversation

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant SPA as React SPA
    participant Auth as Sanctum and ownership
    participant VC as VoiceController
    participant CC as Chat pipeline
    participant DB as Database
    participant PD as PromptDirector
    participant EP as Embedding provider
    participant STT as Whisper STT
    participant PM as Provider manager
    participant AI as LLM provider
    participant Q as Queue
    participant TTS as TTS provider

    User->>SPA: Enter text, image, or recorded speech
    opt Microphone input
        SPA->>Auth: POST voice transcribe with audio
        Auth->>VC: Authorized assistant request
        VC->>STT: Multipart inference request
        STT-->>VC: Transcript
        VC-->>SPA: Transcript JSON
    end
    SPA->>Auth: POST conversation messages
    Auth->>CC: User, assistant and conversation checked
    CC->>DB: Save user message and optional image
    CC->>PM: Find selected model or fallback
    PM-->>CC: LLM provider
    CC->>PD: Assistant prompt plus world context when present
    opt Linked archive and non-empty text
        PD->>EP: Embed current query
        EP-->>PD: Query vector
        PD->>DB: Vector-similar archive entries, up to the archive's limit
    end
    PD->>DB: Read long-term memory
    PD-->>CC: Prompt layout
    alt Assistant mode
        CC->>AI: Chat with prompt and stored history
        AI-->>CC: Content, thinking, optional expression tag
    else The turn has tools, as in agent mode or a world
        CC->>AI: Chat with tool definitions
        loop Until final response, step limit, or failure limit
            AI-->>CC: Tool calls or final content
            CC->>CC: Execute tool with timeout and retries
            CC->>DB: Save tool call
            CC->>AI: Tool result
        end
    end
    CC->>DB: Save reply
    opt World conversation
        CC-->>SPA: Chosen world action, carried out and recorded by the page
    end
    opt Auto-summary enabled and 50 pending messages
        CC->>DB: Acquire memory timestamp lock
        CC-->>Q: Dispatch summary job
    end
    opt Voice message reply
        CC->>TTS: Synthesize first 200 speech-cleaned characters
        TTS-->>CC: Audio, or an error sent with the text reply
    end
    CC-->>SPA: Content, thinking, tools, pose or emotion, optional audio
    SPA-->>User: Render reply and play or animate optional media
```

In voice mode the browser makes three requests: one for the transcript, one for the reply, sent with `voice_mode: true`, and one for the audio. With `/send-voice-message` the audio comes with the reply.

## Commands and chat turns

```mermaid
flowchart TD
    incoming["Incoming message"] --> command{"Starts with a command?"}
    command -->|"/create-image"| imagePrompt["LLM writes the image description"]
    imagePrompt --> imageProvider["Image provider generates it"]
    imageProvider --> reaction["LLM reacts in character"]

    command -->|"/create-video"| videoPrompt["LLM writes the video description"]
    videoPrompt --> queueVideo["Queue the video"]
    queueVideo --> reaction

    command -->|"/change-background"| queueBackground["Queue the background images"]
    queueBackground --> reaction

    command -->|"/send-voice-message"| spoken["Chat turn with audio"]
    command -->|"Unknown, in web chat"| reject["422 with the list of commands"]
    command -->|"No"| tools{"Does the turn have tools?"}
    spoken --> tools

    tools -->|"No"| singleChat["One LLM call"]
    tools -->|"Yes"| loop["Agent loop"]
    tools -->|"Agent mode, or an assistant in a world, without a model that supports them"| rejectModel["422"]

    reaction --> save["Save the reply"]
    singleChat --> save
    loop --> save
    save --> response["Response of the channel"]

    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef async fill:#fef3c7,stroke:#d97706,color:#451a03
    classDef danger fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    class incoming,imagePrompt,imageProvider,videoPrompt,reaction,spoken,singleChat,loop,save,response core
    class queueVideo,queueBackground async
    class reject,rejectModel danger
```

A command checks its input before it saves the user's message. [ARCHITECTURE.md](../../ARCHITECTURE.md#chat-turn-pipeline) lists the commands and tools of each channel.

## Channels

```mermaid
flowchart LR
    web["Web SPA - session and CSRF"] --> webHistory["Load the conversation's stored history"] --> core["ChatMessageHandler and ChatTurnRunner - one pipeline per channel profile"]
    telegram["Telegram Bot API"] --> poller["services:telegram command - one user and assistant"] --> telegramHistory["Load the active conversation"] --> core
    discord["Discord Gateway"] --> bridge["External node-discord-api - trigger decision and bot token"] --> internalApi["Sanctum-protected internal POST"] --> discordHistory["Merge the messages of every assistant in the channel"] --> core
    core --> webDelivery["JSON to SPA"]
    core --> telegramDelivery["Telegram sendMessage - Markdown then plain-text retry"]
    core --> discordDelivery["JSON to bridge - optional base64 voice and image URL"]

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef external fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    class web,webHistory,webDelivery client
    class poller,telegramHistory,internalApi,discordHistory,core core
    class telegram,discord,bridge,telegramDelivery,discordDelivery external
```

Each channel is a profile (`WebChat`, `DiscordChat`, `TelegramChat`) that lists its prompt sections, prompt contributors, tools and commands.

---

[Previous](01-system-context.md) · [Index](README.md) · [Next: Data model](03-data-model.md)
