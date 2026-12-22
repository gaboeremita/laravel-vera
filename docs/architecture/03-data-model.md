# Data model

These diagrams show how the tables are related. Each line is a foreign key, labeled with its column, or a polymorphic relation, labeled `imageable`, `videoable`, `vrmable`, `trackable` or `taggable`. An optional relation has a circle on the side of the table it points to.

To see the columns of a table:

```bash
php artisan db:table messages
```

## Users, assistants and conversations

```mermaid
erDiagram
    conversations ||--o{ messages : conversation_id
    users ||--o{ settings : user_id
    assistants ||--o{ assistant_user : assistant_id
    users ||--o{ assistant_user : user_id
    assistants |o--o{ emotions : assistant_id
    assistants |o--o{ settings : assistant_id
    archives |o--o{ assistants : archive_id
    assistants ||--o{ poses : assistant_id
    poses ||--o| pose_animation_files : pose_id
    world_sessions |o--o{ conversations : world_session_id
    conversations ||--o{ conversation_observers : conversation_id
    conversations ||--o| sentiments : conversation_id
    assistants ||--o| vrm_files : vrmable
    assistants ||--o| images : imageable
    emotions ||--o| images : imageable
    emotions ||--o| videos : videoable
    messages ||--o| images : imageable
    messages ||--o| videos : videoable
```

- **`conversations`** has an `owner` and a `counterpart`, each a user or an assistant (`owner_type`, `owner_id` and the same for the counterpart). `world_session_id` is set for the conversations of a world.
- **`messages`** has a `speaker` in the same form. `role` is `user`, `assistant` or `tool_call`, which is the record of a tool an assistant used.
- **`conversation_observers`** has one row for each user who listened to a conversation between residents.
- **`settings`** has one row per user and assistant, with everything they choose in a JSON column: models, voice, theme.
- **`memory_checkpoint_message_id`** of a conversation is the last message already summarized. It has no foreign key.

## Archives

```mermaid
erDiagram
    users ||--o{ archives : user_id
    archives ||--o{ archive_entries : archive_id
    archives ||--o{ documents : archive_id
    documents ||--o{ drafts : document_id
    documents |o--o{ archive_entries : document_id
    ai_models |o--o{ archives : drafting_model_id
    users ||--o{ tags : user_id
    tags ||--o{ taggables : tag_id
    archive_entries ||--o{ taggables : taggable
```

An archive belongs to a user, and any of their assistants can use it. `retrieval_limit` is the most entries a message brings into the prompt. `embedding` is a vector of 768 numbers, filled by a job after the entry is saved. `documents` holds the Markdown files added to an archive. The name of each one is its path in the compressed file it came in, or its file name, and is unique in its archive. `drafts` holds the entries a model wrote from a document until the user accepts or rejects them. An accepted one keeps its document and the `excerpt` it comes from.

## AI providers

```mermaid
erDiagram
    users ||--o{ ai_providers : user_id
    ai_providers ||--o{ ai_models : provider_id
    voice_providers ||--o{ voice_models : provider_id
    users ||--o{ image_gen_providers : user_id
    image_gen_providers ||--o{ image_gen_models : provider_id
    users ||--o{ video_gen_providers : user_id
    video_gen_providers ||--o{ video_gen_models : provider_id
    video_gen_models |o--o{ videos : video_gen_model_id
    images |o--o{ videos : first_frame_image_id
    users ||--o{ voice_providers : user_id
```

The four types have the same shape: a provider belongs to a user and has many models. API keys are encrypted. `videos` holds emotion videos and generated ones; the generation columns are empty on emotion videos.

## MCP servers, tools and subagents

```mermaid
erDiagram
    users ||--o{ mcp_servers : user_id
    mcp_servers ||--o{ assistant_mcp_server : mcp_server_id
    assistants ||--o{ assistant_mcp_server : assistant_id
    assistants ||--o{ tools : assistant_id
    assistant_mcp_server |o--o{ tools : assistant_mcp_server_id
    assistant_mcp_server ||--o{ skills : assistant_mcp_server_id
    messages ||--o{ subagents : message_id
    ai_models |o--o{ subagents : ai_model_id
```

`tools` and `skills` hold the names of what the user picked for an assistant. A tool without a connection is one of VERA's own. `subagents` holds the work an assistant handed over to answer a message, and those started together share their `run`. A paused one keeps the messages it can go on from.

## Discord

```mermaid
erDiagram
    assistant_user ||--o{ assistant_discord_servers : assistant_user_id
    discord_servers ||--o{ assistant_discord_servers : discord_server_id
    assistant_user ||--o{ assistant_discord_channels : assistant_user_id
    discord_channels ||--o{ assistant_discord_channels : discord_channel_id
    discord_servers |o--o{ discord_channels : discord_server_id
```

A direct message is a `discord_channels` row without a server. A conversation in Discord keeps the channel's Discord id in `conversations.discord_channel_id`, without a foreign key.

## Worlds and sessions

```mermaid
erDiagram
    assistants ||--o{ world_residents : assistant_id
    users ||--o{ world_user : user_id
    world_user ||--o{ world_sessions : world_user_id
    world_sessions ||--o{ resident_activities : world_session_id
    world_residents ||--o{ resident_activities : world_resident_id
    world_sessions ||--o{ world_session_residents : world_session_id
    world_residents ||--o{ world_session_residents : world_resident_id
    regions |o--o{ worlds : spawn_region_id
    regions |o--o{ world_sessions : region_id
    regions ||--o{ passage_links : region_id
    regions ||--o{ passage_links : target_region_id
    worlds ||--o{ regions : world_id
    worlds ||--o{ world_user : world_id
    worlds ||--o{ world_residents : world_id
    regions ||--o{ world_residents : region_id
    regions ||--o{ world_session_residents : region_id
    regions ||--o{ activity_terms : region_id
    ai_models |o--o{ worlds : narrator_model_id
    world_residents |o--o{ activity_terms : vendor_resident_id
    world_sessions ||--o{ world_session_objects : world_session_id
    regions ||--o{ world_session_objects : region_id
    worlds ||--o{ images : imageable
    regions ||--o{ images : imageable
    regions ||--o| tracks : trackable
```

- **`regions`** has the environment file and its `layout`: the floors, zones, objects, spots and passages read from the file's markers. Objects, activities and passages are referenced by their id in that layout, so `object_id`, `activity_id` and `passage_id` have no foreign key.
- **`world_residents`** places an assistant or NPC in a region. `world_session_residents` is where they are in one session.
- **`world_sessions`** belongs to `world_user`, the pair of a user and a world.
- **`resident_activities`** is the log of what each resident did in a session.

## Items and inventories

```mermaid
erDiagram
    worlds ||--o{ items : world_id
    worlds ||--o{ starting_inventories : world_id
    world_residents |o--o{ starting_inventories : world_resident_id
    regions |o--o{ starting_inventories : region_id
    starting_inventories ||--o{ starting_inventory_items : starting_inventory_id
    items ||--o{ starting_inventory_items : item_id
    world_sessions ||--o{ inventories : world_session_id
    world_residents |o--o{ inventories : world_resident_id
    regions |o--o{ inventories : region_id
    inventories ||--o{ inventory_items : inventory_id
    items ||--o{ inventory_items : item_id
    world_sessions ||--o{ handover_requests : world_session_id
    conversations ||--o{ handover_requests : conversation_id
    inventories ||--o{ handover_requests : inventory_id
    world_sessions ||--o{ credit_transactions : world_session_id
    inventories |o--o{ credit_transactions : from_inventory_id
    inventories |o--o{ credit_transactions : to_inventory_id
    sounds |o--o{ items : sound_id
    facts |o--o{ items : reveals_fact_id
    world_sessions ||--o{ item_transfers : world_session_id
    inventories |o--o{ item_transfers : from_inventory_id
    inventories |o--o{ item_transfers : to_inventory_id
    items ||--o{ item_transfers : item_id
    world_sessions |o--o{ items : world_session_id
    world_residents |o--o{ items : made_by_resident_id
    archive_entries |o--o{ items : state_entry_id
    assistants |o--o{ items : offered_by_assistant_id
    items ||--o| images : imageable
```

- `starting_inventories` is what a new session is created with, and `inventories` is what each session has. `holder` says whether it belongs to the player, a resident or an object.
- An empty amount (`null`) means unlimited.
- An item with a `world_session_id` was made by a resident and exists only in that session.
- `credit_transactions` and `item_transfers` are the log of everything that changed hands.

## Facts and quests

```mermaid
erDiagram
    world_residents ||--o{ facts : world_resident_id
    facts ||--o{ fact_relays : fact_id
    world_residents ||--o{ fact_relays : world_resident_id
    world_sessions ||--o{ known_facts : world_session_id
    facts ||--o{ known_facts : fact_id
    world_sessions ||--o{ fact_acknowledgements : world_session_id
    facts ||--o{ fact_acknowledgements : fact_id
    world_residents ||--o{ fact_acknowledgements : world_resident_id
    world_sessions ||--o{ reveal_attempts : world_session_id
    facts |o--o{ reveal_attempts : fact_id
    world_residents |o--o{ reveal_attempts : world_resident_id
    worlds ||--o{ campaigns : world_id
    worlds ||--o{ quests : world_id
    campaigns |o--o{ quests : campaign_id
    world_sessions ||--o{ world_session_quests : world_session_id
    quests ||--o{ world_session_quests : quest_id
    world_session_quests ||--o{ quest_events : world_session_quest_id
    world_sessions ||--o{ quest_offers : world_session_id
    world_session_quests ||--o{ quest_offers : world_session_quest_id
    conversations ||--o{ quest_offers : conversation_id
    world_residents ||--o{ quest_offers : world_resident_id
    world_sessions ||--o{ world_session_campaigns : world_session_id
    campaigns ||--o{ world_session_campaigns : campaign_id
```

- `facts`, `quests` and `campaigns` are the configuration of a world. The other tables record one session.
- `fact_relays` lists other residents who act on a fact once the player knows it, and `fact_acknowledgements` records which residents the player has told a fact they learned.
- A quest's steps, conditions and endings are one JSON `definition`. `world_session_quests` has one row for each time it was started (`run`), and `quest_events` is its log.

## Polymorphic relations

`images`, `videos`, `vrm_files`, `tracks`, `taggables` and the parties of a conversation store a short name in their type column, such as `assistant` or `region`. `AppServiceProvider` has the list of names.

## Framework tables

Laravel's own tables are `sessions` (logins), `personal_access_tokens` (Sanctum tokens, such as the Discord service's), `password_reset_tokens`, `cache`, `cache_locks`, `jobs`, `job_batches` and `failed_jobs`.

---

[Previous](02-conversation-runtime.md) · [Index](README.md) · [Next: RAG and memory](04-rag-and-memory.md)
