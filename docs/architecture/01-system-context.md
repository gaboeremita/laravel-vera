# System context and containers

VERA is a Laravel application with a React front end. People talk to assistants in three places: the browser; Telegram, through a command in this repository; and Discord, through a separate service. The AI services are called over HTTP. VERA keeps the conversations and the files.

## System context

```mermaid
flowchart LR
    person["Authenticated user"]
    telegramUser["Telegram user"]
    discordUser["Discord user"]

    vera["VERA - AI assistant platform"]
    telegram["Telegram Bot API"]
    bridge["node-discord-api - external Gateway bridge"]
    discord["Discord Gateway and API"]
    llm["LLM APIs - OpenAI-compatible or Anthropic"]
    speech["Speech services - whisper.cpp and TTS APIs"]
    imageGen["Image and video generation APIs"]
    embeddings["Ollama embedding API"]
    data[("Application database")]
    assets[("Public and private asset storage")]

    person -->|"HTTPS and session cookie"| vera
    telegramUser --> telegram -->|"Long-polled updates"| vera
    vera -->|"Replies"| telegram
    discordUser <--> discord
    discord <--> bridge
    bridge -->|"Sanctum-authenticated message callback"| vera
    vera -->|"Shared-secret discovery and reply payload"| bridge

    vera --> llm
    vera --> speech
    vera --> imageGen
    vera --> embeddings
    vera <--> data
    vera <--> assets

    classDef actor fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef external fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    classDef store fill:#dcfce7,stroke:#16a34a,color:#052e16
    class person,telegramUser,discordUser actor
    class vera core
    class telegram,bridge,discord,llm,speech,imageGen,embeddings external
    class data,assets store
```

The Discord service, `node-discord-api`, has its own repository.

## Container and component architecture

```mermaid
flowchart TB
    browser["Browser"]
    react["React 19 SPA - React Router, hooks, Three.js"]
    laravel["Laravel 13 HTTP application"]

    subgraph apiLayer["HTTP and authorization"]
        webRoutes["SPA and login routes"]
        apiRoutes["Sanctum-protected JSON routes"]
        auth["Session auth, CSRF, policies, route binding by owner"]
        controllers["API controllers and resources"]
    end

    subgraph domainLayer["Conversation and domain services"]
        prompt["PromptDirector and PromptBuilder"]
        conversation["ChatMessageHandler and ChatTurnRunner"]
        agent["AgentLoopRunner and tools"]
        rag["Archive retrieval and memory summarization"]
        providers["LLM, TTS, image and video managers"]
        worlds["World, resident, session services"]
    end

    subgraph asyncLayer["Asynchronous and long-running work"]
        dbQueue[("Database queue")]
        worker["Laravel queue worker"]
        telegramPoller["services:telegram process"]
        jobs["Embedding, summary, video, background and quest jobs"]
        reverb["Reverb - live updates"]
    end

    postgres[("PostgreSQL with pgvector")]
    cache[("Cache - progress of tool calls and backgrounds")]
    storage[("Filesystem disks - VRM, GLB, images, videos, audio")]
    bridge["External Discord bridge"]
    engines["External AI services"]

    browser --> react --> laravel
    laravel --> webRoutes
    laravel --> apiRoutes --> auth --> controllers
    controllers --> conversation
    controllers --> worlds
    conversation --> prompt
    conversation --> agent
    conversation --> rag
    conversation --> providers
    prompt --> rag
    providers --> engines
    controllers --> postgres
    conversation --> postgres
    worlds --> postgres
    controllers --> storage
    conversation --> storage
    conversation --> cache

    controllers -.-> dbQueue
    dbQueue --> worker --> jobs
    jobs --> postgres
    jobs --> storage
    jobs --> engines
    jobs --> cache

    jobs --> reverb
    reverb -.-> browser
    telegramPoller --> conversation
    bridge --> apiRoutes

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef async fill:#fef3c7,stroke:#d97706,color:#451a03
    classDef store fill:#dcfce7,stroke:#16a34a,color:#052e16
    classDef external fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    class browser,react client
    class laravel,webRoutes,apiRoutes,auth,controllers,prompt,conversation,agent,rag,providers,worlds core
    class dbQueue,worker,telegramPoller,jobs,reverb async
    class postgres,cache,storage store
    class bridge,engines external
```

### What each side does

**The browser** detects speech, plays audio and runs the 3D world. It never calls an AI service directly, so the API keys stay on the server.

**The server** checks that each record belongs to the user, builds the prompts, calls the AI services and saves the results.

---

[Index](README.md) · [Next: Conversation runtime](02-conversation-runtime.md)
