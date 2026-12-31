# VERA

A platform for AI assistants that can work with your data, talk, and live in 3D worlds. Agents use tools, connect to other systems through MCP servers, split work among subagents, and calculate with Python programs. It works with the LLM, voice, image and video providers you choose. Built with Laravel and React.

## Overview

VERA lets you configure AI assistants and talk with them in the web app, Discord and Telegram. Each assistant has their own prompt, expressions, knowledge base, tools and branding.

**Work**

- **Agent mode** lets an assistant call tools over several steps. You pick the tools each one can use.
- **MCP servers** give agents the tools and data of other systems, such as a company's database.
- **Skills** teach agents tested methods, with their own guides and code, such as reviewing a company's finances.
- **Subagents** study the parts of a large question at the same time, in the background, and a **reviewer** checks a full report before you get it.
- **Programs** let an agent calculate in Python, in an isolated container.
- **Charts** show data from a tool or a program, or figures you type.

**Knowledge**

- An **archive** adds relevant knowledge to each conversation.
- **Long-term memory** keeps what happened earlier.
- **Sources** show where each statement of an answer comes from, with the query, program or document entry behind it. Tick "Show sources" on the assistant's page.

**Voice, images and worlds**

- **Voice mode** lets you speak to an assistant and hear the replies, and **dictation** writes what you say in the message input.
- **Images and videos** can be created in the chat.
- **3D avatars** give an assistant a body in the chat. Each new conversation gets a background generated from its opening scene.
- **Worlds** are 3D places you explore, where assistants and NPCs live, with items and quests.

**Appearance**

- **Themes** change the look of the app, and **branding** gives each assistant a company name, colors and logos.

LLM, voice, image and video providers are added and selected in the app.

More documentation:

- [ARCHITECTURE.md](./ARCHITECTURE.md): how it works
- [docs/architecture](./docs/architecture/README.md): diagrams and the data model
- [CONTRIBUTING.md](./CONTRIBUTING.md): code conventions and where new code goes

## Tech Stack

- **Backend:** Laravel 13 (PHP 8.4)
- **Frontend:** React 19 (via Vite, React Router)
- **LLM:** Any OpenAI-compatible API, or Anthropic
- **Voice input (STT):** whisper.cpp, set in `.env`
- **Voice output (TTS):** OpenAI-compatible servers (Orpheus, KittenTTS), OpenAI TTS, Deepgram or ElevenLabs
- **Database:** PostgreSQL with the `vector` extension
- **Live updates:** Laravel Reverb
- **Styling:** Tailwind CSS v4
- **Auth:** Laravel Sanctum (session cookies)

## Prerequisites

- PHP 8.4+
- Composer
- Node.js & npm
- The `pcntl` PHP extension, for agent mode and worlds
- PostgreSQL with [pgvector](https://github.com/pgvector/pgvector)
- An LLM API (OpenRouter, Anthropic, a local server)
- [Ollama](https://ollama.com), for the archive
- `bsdtar`, to add zip and rar files to an archive. macOS includes it; on Debian and Ubuntu it's in the `libarchive-tools` package
- Optional, for [programs](#programs): [Docker](https://www.docker.com)
- Optional, for voice mode: whisper.cpp and a speech service (see [Voice Mode](#voice-mode))

## Installation

```bash
# Clone the repo
git clone <repo-url>
cd laravel-vera

# Install PHP dependencies
composer install

# Install JS dependencies
npm install

# Copy environment file
cp .env.example .env

# Generate app key
php artisan key:generate

# Now edit .env: database, APP_URL, SANCTUM_STATEFUL_DOMAINS, the REVERB_APP_* values
# and the AI providers (see Configuration below)

# Run migrations
php artisan migrate

# Link public storage (required for images and other uploads)
php artisan storage:link

# Create your user
php artisan tinker --execute 'User::create(["name" => "YourName", "email" => "you@email.com", "password" => bcrypt("yourpassword")]);'

# Optional: add the preset voice providers to every existing user
php artisan db:seed --class=VoiceProviderSeeder

# Start the server, the queue workers, Vite and Reverb
composer run dev
```

With Laravel Herd the site is already served, so `npm run dev`, `php artisan queue:work` and `php artisan reverb:start` are enough. [Subagents](#subagents) also need `php artisan subagents:work`.

### Queue Worker

Part of the work runs in the background and needs the queue worker:

```bash
php artisan queue:work
```

Without it, these never finish:

- Archive entries don't get the data that semantic search uses. They are saved, and text search still finds them.
- Conversation summaries, generated videos and avatar backgrounds.
- In worlds, judged quest questions, quest endings and rewards.

Videos, backgrounds and quest progress reach the page through Reverb, so it has to run as well.

## Configuration

### Environment Variables

[`.env.example`](./.env.example) lists the settings and explains each one. These have to be filled in:

| Settings | Needed for |
|---|---|
| `APP_URL`, `SANCTUM_STATEFUL_DOMAINS` | Login. Both are the address you open in the browser |
| `DB_*` | The database |
| `REVERB_APP_ID`, `REVERB_APP_KEY`, `REVERB_APP_SECRET` | Live updates |
| `AI_DEFAULT_*` | Assistants without a selected LLM |
| `AI_EMBEDDING_*` | The archive's semantic search |
| `AI_STT_*` | Voice mode |
| `TELEGRAM_*`, `DISCORD_*` | Those integrations |

### AI Providers

LLM, image, video and voice providers belong to your user and are managed the same way. Each type has its own page for each assistant:

| Type | Page | Formats |
|---|---|---|
| LLM | `/assistants/:id/providers` | `generic` (OpenAI-compatible), `anthropic` |
| Image | `/assistants/:id/image-gen-providers` | `openrouter`, `openai_compatible` |
| Video | `/assistants/:id/video-gen-providers` | `openrouter` |
| Voice | `/assistants/:id/voice` | `openai_compatible`, `openai_tts`, `deepgram`, `elevenlabs` |

**A provider** has a name, an address, an API key (stored encrypted), a format and a prompt.

**A model** has a name, the identifier sent to the provider, a prompt and settings in JSON. LLM, image and video providers also have a schema that says which settings their models take, and their models have **additional config**, which is added to the request as it is.

**SELECT** makes a model the one this assistant uses. Without a selected model, or when it was deleted, the model in `.env` is used.

An LLM also has:

- **Thinking Key**: the field of the response with the model's reasoning, such as `reasoning`
- **Supports Tool Calling**: required for agent mode and for assistants who live in a world
- **Send cache marks** and **Conversation ID field**: for providers that reuse the start of a request when they are told where it ends or which conversation it belongs to
- **Context size in tokens**: how much the model can read at once. With it, long conversations leave out old tool results to make room, and the assistant can open them again. Leave it empty to always send everything

### Voice Providers

`php artisan db:seed --class=VoiceProviderSeeder` adds presets for Orpheus, KittenTTS, OpenAI TTS, Deepgram and ElevenLabs to every existing user.

A voice provider also has **instructions**, a note to yourself on what has to be running. A voice model has a list of **voices**, which you write and which serves as suggestions: you can type any voice the service has. Choosing a voice also selects its model.

With an `openai_tts` model, a `tts instructions` section in the model's prompt tells OpenAI how to speak.

### Images and Videos

There are two ways to create them:

- **Commands**: `/create-image <description>` and `/create-video <description>`, in the web chat and in Discord.
- **Tools**: an assistant in agent mode can create them in the web chat when you ask.

The assistant's LLM writes a detailed description from your request and the conversation, and the assistant replies in character.

**Videos** are generated in the background, so the queue worker and Reverb have to be running. The message shows the status and turns into a player when the video is ready, and a notice appears on any page. A length, shape or sound you ask for ("a vertical 10 second clip") replaces the model's settings, adjusted to what the model supports.

An image attached to a video request becomes its first frame. The video provider downloads it from `PUBLIC_TUNNEL_URL`, so a tunnel to the app has to be open when the video starts. With ngrok, use [`ngrok-policy.yml`](./ngrok-policy.yml), which only lets `/video-frames/` through and sets the `Host` header to `laravel-vera.test` for Herd:

```bash
ngrok http https://laravel-vera.test --url=<your-ngrok-domain> --traffic-policy-file ngrok-policy.yml
```

### Agent Mode

An assistant's mode is chosen on their edit page. In **assistant** mode they answer once per message. In **agent** mode they can call tools before answering in the web chat, if you [picked them](#tools):

- `get_current_datetime`: the date and time
- `basic_calculator`: arithmetic
- `search_documents`: entries of their [archive](#archive), beyond the ones each message brings
- `ask_user`: questions for you, on a card with a field for your answer (text, a number, a date or a period) and, when there is something to suggest, options
- `generate_image` and `generate_video`: images and videos
- `change_background`: the background of a 3D avatar
- `show_chart`: charts of your figures or of data a tool returned (line, area, bar, bars with lines, waterfall, scatter, bubble, pie, donut, funnel, treemap, sunburst, radar, radial bar and sankey), with the figures also in a table
- `run_program`: [programs](#programs) for calculations
- `open_skill`: the [skills](#skills) of their MCP servers
- `open_result`: an old tool result that a long conversation leaves out, when the model has a context size
- `deliver_report`: hands in a report, short or full, in web chat
- `export_report_pdf`: prepares the [PDF of a report](#report-pdfs)
- `start_subagents` and `request_review`: [subagents](#subagents)

Agent mode needs a selected LLM with **Supports Tool Calling**; without one, a message returns an error. The `AGENT_*` settings control the number of steps, the timeout and the retries. See [ARCHITECTURE.md → Agent Mode](./ARCHITECTURE.md#agent-mode--image-generation).

### Tools

The Tools section of the create and edit pages has a checkbox for each tool an assistant or NPC can use, for each group of tools and for all of them. They are only offered the ticked ones.

| Group | Tools for | Mode |
|---|---|---|
| General | The date, arithmetic, questions, charts, programs, subagents and reviews | Agent |
| Images and video | Creating images and videos, and changing a 3D avatar's background | Agent |
| Feelings | Changing how they feel about you | Any |
| World | Moving around, talking to others, items, secrets and quests in a [world](#worlds) | Any |
| MCP servers | Whatever each connected [server](#mcp-servers) offers | Agent |

A new assistant starts with none of VERA's tools ticked, and a new NPC with Feelings and World. The form shows the ticks, so you can change them before saving.

### MCP Servers

An [MCP](https://modelcontextprotocol.io) server gives agents the tools of another system, such as a company's database.

1. **Add the server** on the MCP Servers page, with a name, the full address of its MCP endpoint (such as `http://localhost:3000/mcp`) and a token if it needs one. Saving connects to it and shows what it offers. The names of its tools start with the server's name, so two servers can't have names that differ only in spaces, symbols or capitals.
2. **Connect an assistant or NPC** in agent mode: tick "Connect to this server" under "MCP servers" in their [Tools](#tools) section. All the server's tools and [skills](#skills) start ticked.

A server can manage its own assistants. Connecting to one also asks for the roles the assistant has there, and the changes they request on it wait for your approval on a card in the chat.

When you change a server's address to another host or port, VERA leaves out the saved token and disconnects its assistants. Enter the token of the new address and connect them again.

VERA stops reading an answer from a server that is larger than `AGENT_MCP_RESULT_SIZE` megabytes (32), and tells the assistant to ask for less.

When a server can't be reached or fails to list its tools, the assistant is told, so they can say that its data is missing. See [ARCHITECTURE.md → MCP Servers](./ARCHITECTURE.md#mcp-servers).

### Skills

A skill is a tested method for one kind of work: instructions, guides and Python code that an MCP server provides. An assistant opens it when you ask for the work it is made for, such as a full report, and works the way it says. They answer other questions directly.

In the web chat, each skill is also a command with its name, such as `/sales-report how did we do last year?` for a skill called `sales-report`. VERA opens that skill before the assistant starts, so the assistant works with the one you chose.

1. [Add the server](#mcp-servers) and connect the assistant to it.
2. Tick the skills under the server's name in the assistant's [Tools](#tools) section.
3. Tick "Run programs" too, so the assistant can use the code of the skill, and "Subagents" and "Reviewer" for skills that share out the work.

Ticking a skill lets its code run without asking you each time, including after the server changes it. The code runs like any other [program](#programs), in an isolated container that can only read data. See [ARCHITECTURE.md → Skills](./ARCHITECTURE.md#skills).

### Programs

An assistant in agent mode can write and run Python programs, for answers that take several calculations or combine several results. A program can call the MCP tools that their server marks as read-only and load results the assistant already has, so the figures reach the calculation without being copied. The chat shows each program under the reply's tools. Programs work in the web chat, outside worlds.

1. Install Docker and build the image, again after each change in `resources/python`:

   ```bash
   docker build -t vera-python resources/python
   ```

2. Tick "Run programs" in the [Tools](#tools) section of the assistant's page.

If several versions of Docker are installed, set `AGENT_DOCKER_BINARY` to the full path of the one to use, such as `/usr/local/bin/docker`.

Programs run in a container without network, access to your files or administrator rights. What a program loads stays for the next ones, until the reply or the subagent ends. An assistant can also share a program that loads data, and then it runs for each of their subagents and for the reviewer before they start. The limits are in `.env`:

| Setting | Limits | Default |
|---|---|---|
| `AGENT_PROGRAM_TIMEOUT` | Seconds | 300 |
| `AGENT_PROGRAM_MEMORY` | Megabytes of memory | 512 |
| `AGENT_PROGRAM_CPUS` | CPUs | 1 |
| `AGENT_PROGRAM_PROCESSES` | Processes | 64 |
| `AGENT_PROGRAM_OUTPUT` | Characters it can print, and characters of its result | 30000 |
| `AGENT_SHOWN_TABLE` | Characters of a table the model reads. Charts and programs use the whole table | 6000 |

On a public server, containers need stronger isolation, because they share the server's kernel and whoever can use Docker can control the server. See [ARCHITECTURE.md → Programs](./ARCHITECTURE.md#programs).

### Report PDFs

Reports appear in web chat. Ask for a PDF in chat or type `/export-pdf` to export the latest finished report. Add a brief, such as `/export-pdf last quarter’s sales by region`, to request a new report with a PDF. Full-review skills can also include a PDF in their delivery instructions. When a report has an export, its card shows the title, sections, and PDF status. Once the file is ready, the card shows its name, size, date, and a **Download PDF** button.

PDFs use the assistant’s configured branding. Every page has the logo, who the report was prepared for and its date at the top, and the title and page number at the bottom. They preserve the report’s charts, quotations, and linked **Based on** entries. Downloads require access to the conversation.

The queue worker needs Node.js 24 or later, Chrome or Chromium, and the production Vite build from `npm run build`. Select a custom executable with `REPORT_PDF_CHROME_BINARY` or `REPORT_PDF_NODE_BINARY`. Keep PDFs on the private `local` disk by default, or set `REPORT_PDF_DISK` to a private disk shared by the worker and web server.

### Subagents

An assistant in agent mode can split a large question among subagents: separate workers that each investigate one part in the background while you keep chatting. When the last one finishes, the assistant continues on their own with what they found, and can start more when something is still open. They can also have a full report checked by a reviewer, which looks the figures up again, and any other answer when you ask for it. Both work in the web chat, outside worlds.

- **Turning them on**: tick "Subagents" and "Reviewer" in the Tools section of the assistant's page.
- **Model for subagents**: optional, on the same page. Every subagent runs on it, so a cheaper model can do the lookups. Without one, they run on the assistant's own model.
- **Model for the reviewer**: optional, on the same page. Without one, the reviewer runs on the assistant's own model.
- **What they can use**: the date, the archives, and the tools of the assistant's MCP servers that the server marks as read-only. If the assistant has [programs](#programs), subagents use those tools inside their programs, which takes fewer steps. Otherwise they call them directly and have the calculator.
- **In the chat**: a card per subagent shows its task, model, steps, findings and token use, and a button stops it.

An assistant can start up to `AGENT_MAX_SUBAGENTS` (25) for a message. A subagent that uses its `AGENT_LONG_TASK_STEP_LIMIT` steps (50) or its `AGENT_SUBAGENT_TIMEOUT` seconds (900) pauses, and its card shows what it has. You can let it go on, with `AGENT_EXTRA_STEPS` more steps (25) or the same time again, or finish with what it has. The assistant waits for your answer, and a notice asks for it on the other pages. When the assistant runs out, their reply says so and shows a button to continue.

Each subagent makes its own model calls, so a question that uses them costs several times more. They need one command running, which `composer run dev` includes:

```bash
php artisan subagents:work
```

It runs every waiting subagent at the same time, each in a process of its own. Restart it after changing `.env`. Stopping it stops the subagents that are working, and they count as failed when it starts again.

Live updates need Reverb. See [ARCHITECTURE.md → Subagents](./ARCHITECTURE.md#subagents).

### Live Replies

The web chat shows an assistant's thinking and reply while they write them. "Stream thinking" and "Stream replies" on the Settings page (`/assistants/:id/settings`) turn each one off. A full report appears once it has passed its checks.

This needs Reverb. Without it, replies arrive complete.

### Theming

Each assistant has a theme, chosen on the Settings page (`/assistants/:id/settings`):

| Value | Description |
|---|---|
| `default` | Light, clean, minimal |
| `terminal` | Classic green-on-black CRT terminal |
| `slate` | Light, cool blue-grey, squared-off |
| `grimoire` | Light parchment, warm-toned, with serif lettering |

[CONTRIBUTING.md](./CONTRIBUTING.md#adding-a-new-theme) explains how to add one.

### Branding

An assistant can carry the brand of the company they work for. It is set on their Settings page or when they are created, and every part is optional:

- **Company name**
- **Three colors**: main, second and third. Report PDFs use them for headings, tables and charts.
- **Logo** (the symbol with the name), **icon** (only the symbol) and **wordmark** (only the name), as SVG, PNG, JPG or WebP files. Each can have a version for dark backgrounds. Scripts and links to other sites are removed from SVG files.

The header of the assistant's pages shows the icon, or else the logo, the wordmark or the company name, whichever is set first in that order.

### Prompt Configuration

Each assistant's prompt is a tree of sections, stored as JSON and edited on the Prompt page. You choose the sections and their names. The assistant's emotions or poses are added to the prompt automatically. The **opening message** is the first message of a new conversation.

**LLM provider and model prompts** are plain text and follow the assistant's own sections whenever an assistant or resident speaks or acts. An empty prompt adds nothing. The narrator of a world, quest judging and memory summaries don't receive them.

**Voice provider and model prompts** are only added when the reply will be spoken. Instructions for one service, such as Orpheus's `<laugh>` tag, belong there, so they disappear when the assistant changes to another voice.

### Archive

An archive is a knowledge base. The Archives page lists yours and creates and deletes them, and an assistant's edit page sets which one they use. Several assistants can share an archive. It holds two things:

- **Entries**, with a title, content, tags and keywords. With each message, the entries closest to it in meaning are sent to the assistant, up to the archive's "Entries per message", which is 5 unless you change it.
- **Documents**, which are Markdown files. You add `.md` files, or zip and rar files with them inside, when you create the archive or later, next to the documents already there or in place of all of them. A file with the same name as a document replaces it.

Assistants don't read documents, but a model can draft entries from them. Choose the archive's drafting model, which has to support tools, then press "Draft all" for every document not drafted yet, or open one and press "Draft entries". It runs on the [queue worker](#queue-worker). Each draft appears next to the text it comes from and the closest entry of the archive, with a warning for numbers and names the document doesn't have. You can edit a draft, then accept it as a new entry, replace the closest entry with it, or reject it. Nothing enters the archive until you accept it. Replacing a document with a different text deletes its unreviewed drafts.

PHP's `upload_max_filesize`, `post_max_size` and `max_file_uploads` settings limit how much can be added at once. A compressed file counts as one file.

Entries need Ollama, with the model set in `AI_EMBEDDING_MODEL`, and the [queue worker](#queue-worker):

```bash
ollama pull nomic-embed-text
```

While Ollama isn't running, an assistant with an archive can't answer. See [RAG and long-term memory](./docs/architecture/04-rag-and-memory.md) for how the search works.

### Conversation Memory

A conversation can keep a written summary of what happened, which is added to the assistant's prompt so they remember events beyond the messages the model receives. On the **Memory** page of a conversation you can:

- edit the summary
- summarize the messages since the last time, or the latest 200 messages again
- turn on **auto-summarize**, which runs each time 50 new messages accumulate
- tell the assistant how to summarize

It needs the [queue worker](#queue-worker). See [ARCHITECTURE.md → Conversation Memory](./ARCHITECTURE.md#conversation-memory).

## Voice Mode

Speak to an assistant and hear the replies. It is optional. See [ARCHITECTURE.md → Voice Mode](./ARCHITECTURE.md#voice-mode) for how it works.

### Setup

Voice mode needs three things:

1. **Speech to text**: a whisper.cpp server, set in `AI_STT_URL`. Run it with `--convert`, because Discord's voice messages aren't WAV files.
2. **Text to speech**: a voice selected on the Voice page. OpenAI, Deepgram and ElevenLabs only need an API key. Orpheus and KittenTTS run on your machine.
3. **The voice detection files**, which the browser loads from this app. `npm install` downloads them to `node_modules`, and git ignores the folders where the app serves them, so they have to be copied:

   | Copy | To |
   |---|---|
   | `node_modules/@ricky0123/vad-web/dist/`: `bundle.min.js`, `vad.worklet.bundle.min.js` and the `.onnx` files | `public/vendor/vad/` |
   | `node_modules/onnxruntime-web/dist/`: the `.wasm` files | `public/vendor/vad/` |
   | `node_modules/onnxruntime-web/dist/`: the `.mjs` files | `storage/app/vad/` |

The app doesn't start or stop the speech services.

### Dictation

Press the microphone next to the message input, or next to a text answer on a question card, speak, and press it again to stop. What you said is added to that field, and nothing is sent until you send it. Dictation only needs the speech to text service. Voice mode and dictation use one microphone, so starting one ends the other.

whisper.cpp expects English unless it is started with `--language`. `--language auto` detects the language.

**Example setup: Orpheus (macOS, with Homebrew).** A large, expressive model with vocal tags such as `<laugh>`:

```bash
# 1. Speech to text: whisper.cpp
brew install whisper-cpp ffmpeg
mkdir -p ~/whisper-models
curl -L -o ~/whisper-models/ggml-medium.bin \
  https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin
whisper-server -m ~/whisper-models/ggml-medium.bin --host 127.0.0.1 --port 8080 --convert

# 2. The Orpheus model, served by llama.cpp
brew install llama.cpp
# Download an Orpheus GGUF file, then:
llama-server -m /path/to/orpheus.gguf --host 127.0.0.1 --port 8081 -c 8192

# 3. Orpheus's speech API: Orpheus-FastAPI
git clone https://github.com/Lex-au/Orpheus-FastAPI.git
cd Orpheus-FastAPI
python3.11 -m venv venv && source venv/bin/activate   # needs Python 3.8–3.11
pip3 install torch torchvision torchaudio              # non-CUDA build on macOS
pip3 install -r requirements.txt
mkdir -p outputs static
cp .env.example .env
# edit .env: ORPHEUS_API_URL=http://127.0.0.1:8081/v1/completions
python app.py   # serves on :5005
```

The preset voice provider already points to `http://127.0.0.1:5005/v1/audio/speech`. Open the Voice page, expand Orpheus and choose a voice.

Orpheus needs llama.cpp: with Ollama it sometimes answers with ordinary text, which is heard as garbled speech (see [ARCHITECTURE.md](./ARCHITECTURE.md#infrastructure-stack)). A reply takes 5 to 15 seconds on consumer hardware.

**Example setup: KittenTTS (macOS, with Homebrew).** A small model that answers in under a second on the CPU:

```bash
brew install espeak-ng
git clone https://github.com/devnen/Kitten-TTS-Server.git
cd Kitten-TTS-Server
python3.12 -m venv venv && source venv/bin/activate   # needs Python 3.10–3.12
pip install -r requirements.txt
python server.py   # serves on :8005, downloads the default model on first run
```

The preset voice provider already points to it. To load another size of the model, use the server's own page at `http://127.0.0.1:8005`.

## Discord Integration

Assistants can chat in Discord servers and direct messages. Discord needs a connection that stays open, so a separate service, [node-discord-api](https://github.com/gaboeremita/node-discord-api), connects the bots and calls this app. It holds the bot tokens, and this app never talks to Discord directly. See [ARCHITECTURE.md → Discord Integration](./ARCHITECTURE.md#discord-integration).

### Setup

1. Install node-discord-api by following its own instructions.
2. Set `DISCORD_API_URL` and `DISCORD_API_SECRET` in this app's `.env` to the port and secret in the service's `.env`. They protect the calls from this app to the service.
3. Create a token for the service to call this app as your user, and put it in the service's `.env` as `DISCORD_API_TOKEN`:
   ```bash
   php artisan tinker --execute 'echo App\Models\User::find(1)->createToken("discord-api")->plainTextToken;'
   ```
4. Open the assistant's **Discord** page (`/assistants/:id/discord`). It shows the servers and channels their bot is in.

### Using it

For each channel, choose when the assistant answers: never, always, when mentioned, or when their name is written. You can also write a prompt for each server, channel and direct message.

`/create-image`, `/create-video` and `/send-voice-message` work in Discord. A video arrives later, as a reply to the message that asked for it. When you send a voice message, the assistant can answer with voice, text or both; this is chosen on the same page.

Assistants in the same channel see each other's messages.

## Telegram Integration

The Telegram bot talks as one assistant. Set the `TELEGRAM_*` values in `.env` and run:

```bash
php artisan services:telegram
```

In the chat, `/list` shows the conversations, `/new` starts one, `/switch` changes to another and `/current` shows the active one.

## Worlds

A **world** is a 3D place you explore in first person, where you walk up to assistants and NPCs and talk to them. See [ARCHITECTURE.md → Worlds](./ARCHITECTURE.md#worlds) for how it works.

### Creating a World

1. **Create the world** from the Worlds page: name, slug, description, and one prompt for the assistants and another for the NPCs who live there.
2. **Add a region** in the world's REGIONS tab. A region is one 3D environment, uploaded as a GLB file of up to 50 MB, with its own theme, music and prompts. A world can have many regions.
3. **Join the regions** by linking their passages.
4. **Choose the spawn point** in the WORLD tab → START. Sessions need one.
5. **Add residents** to each region.

Other settings of the WORLD tab:

- **SENTIMENTS**: how residents feel about you, each from -10 to 10, starting at 0. The score shapes how they treat you, and they change it themselves. Quests and activities can depend on it. Assistants also have sentiments of their own for chats outside worlds, in their settings.
- **CREATOR MODE**: the password for the Creator menu (`T`), which changes items, facts, quests, objects and residents in a session.

### Markers

An environment file can describe itself with custom properties (`vera`) on empty objects, which mark floors, zones, objects, places to sit or do something, and passages. They are read when the file is uploaded, and the invalid ones are listed as warnings. With them, residents know the place, can walk around and can use what is there. Markers can only be edited in the 3D file.

Every visible mesh is solid. A mesh with "collision" in its name is solid and hidden.

### Residents

A resident has a position, an optional opening message and an optional prompt for that place. Their **behavior** is one of:

- **Stationary**: they stay where they are
- **Roam**: they walk in random directions, a short stretch at a time
- **Route**: they walk through a list of stops
- **Autonomous**: they decide what to do with their own LLM, every 10 to 30 seconds, or every 20 to 60 while they sit, lie or recline. They stop deciding after 5 minutes without any input from you

An assistant needs an LLM that supports tool calling to live in a world.

**NPCs** are characters made for worlds, with their own page. They are configured like an assistant and can live in several worlds. One without an LLM uses the fallback. Removing an NPC from a world doesn't delete them.

**Poses** belong to a posture: standing, sitting, lying, reclining or swimming. Each posture has a tab on the assistant's page and a default pose. The standing and swimming tabs also have the poses for walking, greeting and swimming.

### World Sessions

Each playthrough is a **session**. A new one starts from zero: position, conversations, items and quests. Resuming one returns you to where you were. Deleting one also deletes its conversations.

The conversations of a session also appear in the assistant's conversation list. Outside the world, they answer without knowing where they are.

### Exploring a World

Walk with the keyboard and look with the mouse. Within 4 m of a resident, `C` starts a conversation. You can keep walking while you talk; the conversation closes when you are more than 12 m apart and continues the next time.

| Key | What it does |
|---|---|
| `C` | Talk to the nearest resident |
| `V` | Voice mode, during a conversation |
| `B` | Start or stop a dictation, during a conversation |
| `F`, `X` | Ask the resident to follow you, or to stop |
| `M` | Map |
| `Tab` | Inventory |
| `J` | What you have learned |
| `K` | Quests |
| `E`, `G` | See what you can do with the nearest object, or in this area |
| `O` | Hear residents' lines spoken, or stop hearing them |
| `L` | Listen in on residents talking within 12 m, or stop |
| `N` | Mute the region's music, or play it again |
| `Q`, `Shift`, `Space` | Crouch, run, jump |
| `P` | Pause |
| `T` | Creator menu |
| `I` | Show or hide the performance display |

During a conversation, residents can go somewhere, follow you, sit, swim, use objects, do several things in order, or go and talk to someone else.

### Items, Inventory and Credits

A world has its own **items** (WORLD tab → ITEMS), each with a name, a description and, optionally, a price, an image and a sound. An item can also say in plain language what examining it reveals and what it takes to use it, the credits and items it releases, and whether it is used up.

The player, the residents and the objects have an **inventory** of items and **credits**. Every new session starts with a copy of what is configured here:

- **Player**: WORLD tab → START → PLAYER STARTING INVENTORY.
- **Resident**: REGIONS tab → region → RESIDENTS → a resident → Starting inventory. Items marked **For sale** make them a vendor.
- **Object**: REGIONS tab → region → OBJECTS → an object → STOCK. The player can take the items marked **Can be taken**.

Amounts can be unlimited (∞), except the player's credits. A resident needs a model that supports tool calling to hold anything.

In a conversation, the gift button gives the resident credits or items, and a vendor's goods are listed at the top. Residents decide in character what to give, sell or keep. They can ask you for something, which you accept or decline. Nothing leaves your inventory unless you give it, accept a request or pay.

### Object Activities

What an object offers (REGIONS tab → region → OBJECTS → an object → ACTIVITIES) can have **responses**, a list read in order:

- **Conditions** say when a response can happen. They can depend on items, credits, facts, sentiments, quests and the state of the object, or be a requirement in plain language.
- **Effects** say what it does: give or take items and credits, reveal a fact, show a text, or let the player through the object.

The first response whose conditions are met happens. An activity without responses always works. An object that can let the player through blocks them until it does.

The **narrator**, an LLM chosen in the WORLD tab → WORLD PROMPTS, judges the plain-language requirements and writes what you read.

### Facts

A **fact** is something a resident knows and tells you when the moment fits, as you describe in plain language. The narrator checks that moment before they tell it, unless **Review reveals** is off.

### Quests

A **quest** (WORLD tab) has steps, conditions to complete or fail it, and a description of its possible endings. It starts by itself, when something happens, or when a resident offers it. The narrator writes the ending from what happened in the session. A **campaign** groups quests under an ending of its own.

## Expression System

Assistants with a portrait image express themselves with emotions, and those with a 3D avatar with poses. Both are managed on the assistant's page, in a regular set and a restricted one.

- **Emotions** have an image and an optional video. An `[emotion: name]` tag in the reply picks the one to show.
- **Poses** have a facial expression and an optional animation (VRMA or FBX), with one version per posture. A `[pose: name]` tag in the reply plays one, and the prompt asks for one in every reply. In the chat, a standing pose named `thinking` repeats while the assistant works on a reply, and one named `talk` while its text arrives or it is read aloud.

The model receives both sets in every conversation, with the restricted one in its own group. The assistant's prompt decides when they use it.

`php artisan emotions:sync --assistant=<id>` creates an assistant's emotions from the files in `storage/app/private/emotions/images` and `images/restricted`, with the matching `videos` folders. It removes the emotions that have no image there.

## License

MIT — see [LICENSE](LICENSE) for details.
