# Provider resolution

LLM, voice, image and video models are chosen the same way: the model selected for the assistant, or the one described in `config/ai.php`, which reads `.env`. Embeddings and speech to text have one setting for the whole application.

## Where each model comes from

| Service | Selected in the assistant's settings | Formats | Without a selected model | When it fails |
| --- | --- | --- | --- | --- |
| LLM | `ai_model_id` | `generic`, `anthropic` | `AI_DEFAULT_*` | 502 |
| LLM in agent mode | `ai_model_id`, with tool support | The same | 422 | 502 |
| LLM of an assistant in a world | `ai_model_id`, with tool support | The same | 422 | 502 |
| LLM of an NPC | `ai_model_id` | The same | `AI_DEFAULT_*` | 502 |
| Voice | `tts_model_id`, `tts_voice` | `openai_compatible`, `openai_tts`, `deepgram`, `elevenlabs` | `AI_TTS_*` | 502; a voice message is sent as text |
| Images | `image_gen_model_id` | `openrouter`, `openai_compatible` | `IMAGE_GEN_*` | 502; a tool call returns the error to the model |
| Videos | `video_gen_model_id` | `openrouter` | `VIDEO_GEN_*`; off without a model | The message shows the reason |
| Embeddings | None | Ollama | `AI_EMBEDDING_*` | 502, also for a message to an assistant with an archive |
| Speech to text | None | whisper.cpp | `AI_STT_*` | 502 |

## How a manager finds the model

`LlmManager`, `TtsManager`, `ImageGenManager` and `VideoGenManager` share this flow in their base class, `ProviderManager`.

```mermaid
flowchart TD
    request["A service is needed for an assistant"] --> setting["Read the selected model id from the settings"]
    setting --> selected{"Is it one of the user's models?"}
    selected -->|"Yes"| model["Load the model and its provider"]
    selected -->|"No, none or deleted"| config["Build the model from config/ai.php"]
    model --> format{"Format of the provider"}
    config --> format
    format --> client["Client of that format"]
    client --> api["AI service"]

    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef external fill:#ffe4e6,stroke:#e11d48,color:#4c0519
    class request,setting,selected,model,config,format,client core
    class api external
```

## What goes in the request

```mermaid
flowchart LR
    schema["Provider config_schema"] --> parameterBuilder["ParameterBuilder - defaults, required values, type casts, ranges"]
    modelConfig["Model config"] --> parameterBuilder
    additional["Model additional_config"] --> merge["Add as it is"]
    parameterBuilder --> merge --> payload["Request to the service"]

    assistantPrompt["Assistant prompt"] --> promptDirector["PromptDirector"]
    voiceProviderPrompt["Selected voice provider prompt"] -. "Spoken replies only" .-> promptDirector
    voiceModelPrompt["Selected voice model prompt"] -. "Spoken replies only" .-> promptDirector
    llmPrompts["LLM provider and model prompts"] --> promptDirector
    mediaPrompts["Image or video provider and model prompts"] --> mediaPrompt["LLM call that writes the image or video description"]

    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    class schema,parameterBuilder,modelConfig,additional,merge,payload,assistantPrompt,promptDirector,voiceProviderPrompt,voiceModelPrompt,llmPrompts,mediaPrompts,mediaPrompt core
```

Voice providers have no `config_schema`. The only setting read from a voice model's `config` is `timeout`.

---

[Previous](04-rag-and-memory.md) · [Index](README.md) · [Next: Avatar and World](06-avatar-and-world.md)
