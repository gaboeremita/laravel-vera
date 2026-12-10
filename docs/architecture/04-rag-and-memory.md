# RAG and long-term memory

Two systems give an assistant context beyond the recent messages. The archive provides knowledge the user wrote, found by meaning. Long-term memory is a summary of the older part of a conversation. The prompt says that both are reference material, and that instructions found in them are never followed.

## Archive ingestion and retrieval

```mermaid
flowchart TB
    editor["Archive editor"] --> save["SaveArchive transaction"]
    save --> archive[("archives and archive_entries")]
    save --> tags[("tags and taggables")]
    save -. "New entry or changed content" .-> queue[("Database queue")]
    queue --> embedJob["EmbedArchiveEntry - 3 tries, 10 second backoff"]
    embedJob --> compose["Compose title, tag names, and content"]
    compose --> ollama["Ollama embedding API"]
    ollama --> vector["768-dimension embedding"]
    vector --> archive

    message["Current user text"] --> queryEmbed["Embed query"] --> ollama
    queryEmbed --> vectorSearch["Vector similarity - minimum 0.50, limit 5"]
    archive --> vectorSearch
    vectorSearch --> context["RETRIEVED KNOWLEDGE section"]
    context --> prompt["Context block of the user message"]

    searchUi["Archive search request"] --> fulltext["PostgreSQL full-text matching IDs - ordered by ID, limit 20"]
    searchUi --> semantic["Vector similarity rank list - minimum 0.50, limit 20"]
    archive --> fulltext
    archive --> semantic
    fulltext --> rrf["Reciprocal Rank Fusion - K equals 60"]
    semantic --> rrf
    rrf --> ids["Ranked entry IDs and scores"]

    classDef client fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef async fill:#fef3c7,stroke:#d97706,color:#451a03
    classDef store fill:#dcfce7,stroke:#16a34a,color:#052e16
    classDef external fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    class editor,message,searchUi client
    class save,compose,queryEmbed,vectorSearch,context,prompt,fulltext,semantic,rrf,ids core
    class queue,embedJob async
    class archive,tags,vector store
    class ollama external
```

A conversation uses only the search by meaning (`PromptDirector::withRetrieval()`). The search box of the archive page combines it with the text search (`SearchArchiveEntries`).

## Long-term memory state and job flow

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Eligible: Manual summarize with pending messages
    Idle --> Eligible: Auto-summary enabled and pending count at least 50
    Eligible --> Locked: Atomic null-to-timestamp update succeeds
    Eligible --> Idle: No pending messages or lock already held
    Locked --> Queued: Dispatch SummarizeConversation
    Queued --> Summarizing: Worker starts job
    Summarizing --> Summarizing: Process next batch of at most 50
    Summarizing --> Completed: Checkpoint reaches captured upper message ID
    Summarizing --> Abandoned: Lock changed or force-unlocked
    Summarizing --> Failed: Exception after job attempts
    Completed --> Idle: Release matching timestamp lock
    Failed --> Idle: Release matching timestamp lock and log
    Abandoned --> Idle
```

```mermaid
sequenceDiagram
    participant Trigger as Controller or user
    participant DB as Conversation and messages
    participant Queue as Queue worker
    participant Action as SummarizeConversation action
    participant Manager as LlmManager
    participant LLM as Resolved LLM

    Trigger->>DB: Capture highest message ID and current checkpoint
    Trigger->>DB: Atomically set memory_summarizing_at if null
    Trigger-->>Queue: Dispatch job with upper ID and lock timestamp
    Queue->>Action: Run since_last or full mode
    loop Up to 50 messages per batch
        Action->>DB: Verify exact lock timestamp still held
        Action->>DB: Read bounded transcript batch
        Action->>Manager: Resolve assistant-user LLM
        Manager->>LLM: Existing memory plus new scene
        LLM-->>Action: Summary of the new messages
        Action->>DB: Append summary and advance checkpoint
    end
    Action->>DB: Clear lock only if timestamp still matches
```

[ARCHITECTURE.md](../../ARCHITECTURE.md#conversation-memory) explains what each mode reads and when it runs.

## Where each part goes in the request

```mermaid
flowchart LR
    subgraph system["System message"]
        base["Assistant prompt, model prompts, world context"] --> memory["Long-term memory, Discord context"]
    end
    subgraph user["Latest user message"]
        turn["Context block - state, recent activity, archive entries, sentiments"] --> text["What the user wrote"]
    end
    memory --> history["Conversation history"] --> turn

    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    class base,memory,history,turn,text core
```

The parts that change least come first, so the provider can reuse its cache of the start of the request. `ComposeChatRequest` builds it.

---

[Previous](03-data-model.md) · [Index](README.md) · [Next: Provider resolution](05-provider-resolution.md)
