# VERA architecture diagrams

These pages show in diagrams how VERA is built. [ARCHITECTURE.md](../../ARCHITECTURE.md) explains the same parts in text.

## Reading order

1. [System context and containers](01-system-context.md): the people, services and storage around VERA, and its main parts
2. [Conversation runtime](02-conversation-runtime.md): a message from start to finish, the commands, and what differs in Discord and Telegram
3. [Data model](03-data-model.md): the tables and how they are related
4. [RAG and long-term memory](04-rag-and-memory.md): the archive, its search, and the conversation summaries
5. [Provider resolution](05-provider-resolution.md): how the LLM, voice, image and video models are chosen
6. [Avatar and World runtime](06-avatar-and-world.md): avatars, poses, sessions, movement and residents
7. [Deployment and operations](07-deployment-and-operations.md): the processes that have to run, the queued jobs and what happens when something fails
8. [Known gaps](08-code-grounded-caveats.md): behavior that can surprise, and what this repository doesn't include

## Diagram legend

The diagrams use the same visual vocabulary throughout:

- blue: people and clients
- violet: VERA application/runtime components
- green: persisted state
- amber: asynchronous work
- rose: external services
- dashed arrows: optional, asynchronous, or fallback paths

Use only `flowchart`, `sequenceDiagram`, `stateDiagram-v2` and `erDiagram`, without HTML or icons in the labels.

## Where to look in the code

| Topic | Start at |
| --- | --- |
| Routes and access | `routes/web.php`, `routes/api.php`, `AppServiceProvider::bindRouteRecords()` |
| Chat | `ChatMessageHandler`, `ChatTurnRunner`, `app/Services/Chat/Channels`, `PromptDirector`, `AgentLoopRunner` |
| Archive and memory | `SaveArchive`, `SearchArchiveEntries`, `RetrieveArchiveEntries`, `EmbedArchiveEntry`, `SummarizeConversation` |
| AI models | `ProviderManager` and its four managers |
| Discord and Telegram | `DiscordMessageController`, `DiscordController`, `DiscordService`, `TelegramPollCommand` |
| Worlds in the browser | `WorldPage`, `WorldScene`, `useLiveWorld`, `FirstPersonController`, `ResidentController`, `useResidentAgency` |
| Worlds on the server | `ParseEnvironmentLayout`, `RegionLayout`, `WorldToolbox`, `MakeResidentDecision` |
| Settings | `config/ai.php`, `config/agent.php`, `.env.example` |

---

[Next: System context and containers](01-system-context.md)
