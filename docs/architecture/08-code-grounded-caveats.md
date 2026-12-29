# Known gaps

Behavior of the current code that can surprise, and what this repository doesn't include. The sections of [ARCHITECTURE.md](../../ARCHITECTURE.md#current-limitations--planned-work) on voice, Discord, agent mode and memory list their own limitations.

## Behavior

- **Changing only the title or the tags of an archive entry doesn't update its search data.** The vector is made from the title, the tags and the content, but only a change of content queues the job.
- **An assistant with an archive can't answer while Ollama is unreachable.** The search runs before the LLM is called, and its failure ends the turn with a 502.
- **A retried message can be saved up to three times.** The browser sends a message again after [some errors](07-deployment-and-operations.md#when-a-request-fails), and the server saves each one before it calls the AI service.
- **Text matches in the archive search are ordered by id.** The combined result ranks older entries higher than it should among the text matches.
- **Outside its world, a conversation has no world context.** It can be continued from the assistant's conversation list, where they don't know where they are and have no world tools.
- **Worlds depend on the markers of the environment file.** A spot inside a piece of furniture, or a zone that misses part of a room, is imported as it is.

## Not in this repository

- **`node-discord-api`**, the service that connects the Discord bots.
- **Deployment configuration.** `composer run dev` starts the PHP server, the queues, the logs, Vite and Reverb. It doesn't start Telegram, Discord, PostgreSQL, Ollama or the speech services.
- **The voice detection files.** They come with the npm packages and have to be copied (see the [README](../../README.md#voice-mode)).

---

[Previous](07-deployment-and-operations.md) · [Index](README.md)
