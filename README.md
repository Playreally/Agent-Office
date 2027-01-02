<div align="center">

<img src="plugin/.claude-plugin/icon.png" width="96" alt="Agent Office 3D icon">

# Agent Office 3D

**A Claude Code plugin (also for Codex CLI) that gives every sub-agent a desk in a 3D office.**
Watch them work, see your containers fail, walk in and read their screens.

![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-e0a03a)
![Codex CLI plugin](https://img.shields.io/badge/Codex_CLI-plugin-10a37f)
![Node 18+](https://img.shields.io/badge/node-18%2B-3b82c4)
![Windows · macOS · Linux](https://img.shields.io/badge/Windows%20·%20macOS%20·%20Linux-supported-2f9e64)
![License MIT](https://img.shields.io/badge/license-MIT-7c4dff)

[Documentation](https://general009.github.io/Agent-Office/) · [Install](#install) · [Codex CLI](#use-with-codex-cli)

<img src="docs/office.png" alt="Top view of the 3D office with Manager, Flutter, Backend, QA, DevOps and ML rooms" width="100%">

</div>

## What it does

- **Every sub-agent gets a room.** When Claude delegates work, the agent walks to its desk and every `Edit`, `Bash` or `Read` shows up as a speech bubble.
- **Your project decides the team.** `/agent-office:setup` reads the repository and creates one agent per area — Flutter, backend, DevOps, QA… The building grows a furnished room for each one.
- **Errors have a severity.** Every log line, failed tool call and container state is graded *minor*, *moderate*, *major* or *critical*. Agents, desks, monitors and lists take that colour, and from the level you choose the agent panics — red alarm light, siren on the server rack, a trip to the lounge. A line that repeats is grouped into one entry with a counter and raised one level.
- **Stopped containers send agents to the lounge.** When a Docker container exits, crash-loops or turns unhealthy, its agent sits on the sofa until the service is back.
- **Boss mode.** Press <kbd>B</kbd>, walk through the office in third person, stand at a desk and press <kbd>E</kbd> to read that agent's terminal.
- **Claude Code and Codex in one office.** Run both on the same project and each agent wears a **CLAUDE** or **CODEX** tag, so you see which tool is doing what.
- **The real sky.** Sunlight, sky colour and office lamps follow the actual sun at your location.

<table>
<tr>
<td width="50%"><img src="docs/severity.png" alt="Agents coloured by error severity, with the Errors settings open"><br><sub>Error severity: settings and colours by level</sub></td>
<td width="50%"><img src="docs/terminal.png" alt="Boss mode with an agent's terminal open"><br><sub>Boss mode: reading the backend agent's terminal</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/flutter-room.png" alt="Inside the Flutter room with a device lab"><br><sub>The Flutter room, built by <code>/agent-office:setup</code></sub></td>
<td width="50%"><img src="docs/sunset.png" alt="The office after sunset with lamps on"><br><sub>Twenty minutes after the real sunset</sub></td>
</tr>
</table>

## Install

You need [Claude Code](https://claude.com/claude-code) and **Node.js 18 or newer**. Nothing else — the server uses only Node's standard library and the 3D interface ships prebuilt.

Inside Claude Code:

```
/plugin install agent-office --marketplace GENERAL009/Agent-Office
```

Or from your terminal:

```bash
claude plugin marketplace add GENERAL009/Agent-Office
claude plugin install agent-office@agent-office
```

## Quick start

1. Open Claude Code in your project:
   ```bash
   cd my-project
   claude
   ```
   The office server starts on its own when the session starts.
2. Run `/agent-office:office` — it opens the office in your browser (usually `http://127.0.0.1:4777`). Switch the panel to **Live**. The office remembers the view you chose, and `?mode=live` in the address opens Live directly.
3. Run `/agent-office:setup` — Claude reads your project, writes the agents and the office builds their rooms.
4. Give Claude work as usual, for example *"ask the flutter agent to build the login screen"*, and watch the agent walk to its desk.

### Try it without Claude

```bash
git clone https://github.com/GENERAL009/Agent-Office
cd Agent-Office
node plugin/office/ctl.mjs start
```

Open `http://127.0.0.1:4777`. **Simulation** mode runs a pretend team with staged errors and container crashes. Type `flutter` into the "+ teammate" field to watch a new room being built. Stop it with `node plugin/office/ctl.mjs stop`.

## Use with Codex CLI

The plugin also runs under OpenAI's [Codex CLI](https://developers.openai.com/codex), which has its own [hooks](https://developers.openai.com/codex/hooks) (on by default). You need Node.js 18 or newer here too.

```bash
codex plugin marketplace add GENERAL009/Agent-Office
codex plugin add agent-office@agent-office
```

Then start `codex` in your project and open `/hooks` once: Codex skips plugin hooks until you review and trust them. The office server starts with the next session. Open `http://127.0.0.1:4777` and switch the panel to **Live**.

- Shell commands and file edits appear as speech bubbles. When a command's last lines contain an error (`Error:`, `FAILED`, a stack trace…), the agent panics.
- Sub-agents walk to their desks with the task they were given and back to the lounge when they finish. Custom agents in `.codex/agents/*.toml` get their own rooms, just like `.claude/agents/*.md`; sub-agents without a role use the **helper** room.
- **Both at once.** Claude Code and Codex can work on the same project at the same time. Each session's calls stay with its own agents, and once Codex shows up every agent gets a **CLAUDE** or **CODEX** tag (the premium office too, with *LIVE · CLAUDE CODE + CODEX* in the top bar). A Claude-only office looks exactly as before.
- The slash commands above are for Claude Code. In Codex, open the address yourself, or run `node <plugin folder>/office/ctl.mjs start --open`.
- Codex does not run hooks for hosted tools such as web search, so those calls don't show up. Codex reports no exit code to hooks, so a failed command is recognised by its output.
- Like with Claude, the office spends **no model tokens**: the hooks only post to the local server.

## Commands

| Command | What it does |
|---|---|
| `/agent-office:office` | Starts the server if needed and opens the office in your browser |
| `/agent-office:doctor` | Explains why the office doesn't open: server, port, address, Docker |
| `/agent-office:setup` | Reads the project, writes `.claude/agents/*.md` and `.agent-office.json`, builds the rooms |
| `/agent-office:office-watch <agent> <command…>` | Runs a command and streams its output to an agent |
| `/agent-office:office-stop` | Stops the server |
| `/agent-office:premium <pack folder>` | Builds the premium office from your own Synty POLYGON Office pack (see below) |
| <kbd>C</kbd> in the office | Cinema camera: drifts around and flies to whoever is busy |

## Premium office

The free office is drawn in code. The premium office is a full building with real 3D furniture and animated people, built on **your own computer** from the **Synty POLYGON Office** asset pack (paid, you buy it once) with Blender (free) and, optionally, 11 free Mixamo animations. The pack never goes into this repository or anywhere else.

**[Step-by-step guide → PREMIUM.md](PREMIUM.md)**: what to buy and download, what the files look like, and the Mixamo settings.

Short version: install the plugin, put the pack zip in Downloads, open Claude Code and paste:

```text
Build my premium Agent Office. My Synty POLYGON Office zip is in Downloads and my Mixamo clips are in Downloads/mixamo. When it's built, open the office.
```

Claude runs `/agent-office:premium`, which finds your files, converts them in about a minute and opens the office.

## Boss mode

| Key | Action |
|---|---|
| <kbd>B</kbd> | Enter boss mode (you appear next to the entrance) |
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> / arrows | Walk, relative to the camera |
| <kbd>Shift</kbd> | Run |
| Mouse drag / wheel | Turn and zoom the camera |
| <kbd>E</kbd> | Open the monitor you're standing at |
| <kbd>Esc</kbd> | Close the monitor, then leave boss mode |

Every desk's monitor shows its agent's latest log lines and turns red when the agent panics. The DevOps monitoring wall lists every service; the meeting-room screen shows the whole event feed. Agents greet you as you pass — the ones in trouble tell you what broke. Boss mode needs a keyboard.

## What the office watches

### Claude Code

Hooks report prompts, tool calls and sub-agents: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `SubagentStart`, `SubagentStop`, `Stop`, `StopFailure`, `SessionEnd`. The hook script waits at most about a second and always exits successfully, so Claude is never slowed down — even when the office is closed.

### Codex CLI

The same hook script runs under Codex with `--codex` (see [Use with Codex CLI](#use-with-codex-cli)). It listens to `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `SubagentStart`, `SubagentStop`, `Stop`, `Interrupt` and `SessionEnd`, and turns them into the same office events. It prints nothing, because Codex would add hook output to the model's context.

| Codex | In the office |
|---|---|
| shell commands (`Bash`) | speech bubble with the command; an error in the last lines of output makes the agent panic |
| file edits (`apply_patch`) | `Edit` / `Write` bubble with the file name |
| MCP and other local tools | bubble with the tool name |
| `spawn_agent`, then `SubagentStart` / `SubagentStop` | the sub-agent walks to its desk with its task, then back to the lounge |
| `wait_agent`, `send_message` and the other agent-control tools | nothing (they are plumbing, not work) |
| `Interrupt` | the manager stops |

### Docker

If `docker` is on your `PATH`, every container that runs while the office is open is tracked and its logs are followed. A container belongs to an agent by, in order:

1. `containers` in `.agent-office.json` (a compose service name like `api` also matches `shop-api-1`)
2. a role name inside the container name (`shop-flutter-web` → `flutter`)
3. its kind (`api`, `db`, `worker` → backend · `web`, `next` → frontend · `nginx`, `redis`, `grafana` → devops)

No Docker? Everything else keeps working.

### Terminal commands and log files

Run a command through the wrapper — output still appears in your terminal:

```bash
node <plugin folder>/office/run.mjs --agent flutter -- flutter run
```

`/agent-office:office-watch flutter flutter run` does the same from inside Claude. Each line is graded by [severity](#error-severity); a non-zero exit is *major*. Log files are listed in `.agent-office.json`.

## Error severity

The server grades every line before the office sees it. The rules are in `plugin/office/severity.mjs` and covered by `node --test plugin/office/severity.test.mjs`.

| Level | Colour | When |
|---|---|---|
| Info | ![](https://img.shields.io/badge/-%20-64748B) grey | ordinary log lines, 2xx / 3xx / 404 access log |
| Minor | ![](https://img.shields.io/badge/-%20-EAB308) yellow `#EAB308` | warning, deprecated, retrying, timeout, 4xx other than 404 |
| Moderate | ![](https://img.shields.io/badge/-%20-F97316) orange `#F97316` | one ERROR line, a caught exception, a failed tool call, one 5xx |
| Major | ![](https://img.shields.io/badge/-%20-DC2626) red `#DC2626` | Traceback, unhandled exception, `SomethingError:` / `SomethingException:`, container `unhealthy`, a command exiting non-zero |
| Critical | ![](https://img.shields.io/badge/-%20-7F1D1D) blood red `#7F1D1D` | FATAL, PANIC, CRITICAL, OOMKilled, segfault, container exited with an error or restarting 3+ times in 3 minutes, database auth errors (`password authentication failed`, `role … does not exist`), `ECONNREFUSED` to a database |

- **Repeats.** The same line (timestamps, numbers and ids removed) seen 5 times within 2 minutes moves up one level. It stays one grouped entry with a counter, so a Postgres FATAL every 10 seconds shows as one critical row `×12`, not a flood.
- **Recovery.** A container that comes back `up` clears its problem. A log problem that has not repeated for 2 minutes steps down one level every 20 seconds until it is gone, and the agent returns to work.
- **"0 errors", "no errors found", `error_handler`** and similar are not errors.

### Settings

Open **Errors** in the office panel:

| Setting | Options | Default |
|---|---|---|
| Panic threshold | Minor · Moderate · Major · Critical — from this level the agent panics: red light, siren, lounge | Major |
| Colour mode | **By status** — bubbles, desk lamp, monitor, Services and Events in the level's colour · **Red only** — like before: red from the threshold, nothing below | By status |
| Sound | Off · Major · Critical | Critical |
| Events feed | All · Minor+ · Moderate+ · Major+ — hide lower levels | All |

Your choice is saved in this browser. A project can set its own defaults and rules in `.agent-office.json`:

```json
{
  "severity": {
    "panicAt": "major",
    "sound": "critical",
    "colorMode": "status",
    "feedMin": "minor",
    "rules": {
      "critical": ["payment gateway down"],
      "ignore": ["/api/extension/commands/next"]
    }
  }
}
```

`rules` takes regular expressions per level (`critical`, `major`, `moderate`, `minor`, `info`) and `ignore` for lines the office should never show. Without a `severity` key everything works with the defaults above. The top of the panel counts active problems by level: **● 2 critical ● 1 major ● 4 minor**.

## Configuration

`.agent-office.json` in your project root is optional — `/agent-office:setup` writes it for you.

```json
{
  "team": [
    { "id": "flutter", "name": "Flutter" },
    { "id": "backend" },
    { "id": "devops" }
  ],
  "containers": { "api": "backend", "redis": "devops" },
  "ignoreContainers": [],
  "logs": [{ "path": "logs/api.log", "agent": "backend" }],
  "allContainers": false,
  "docker": true
}
```

**A card for each person.** Click someone in the list: their card shows who they are, what they are doing now, their services and their recent activity. A team entry can add to it:

```json
{ "id": "backend", "name": "Server", "description": "The API and the database.", "links": [{ "label": "Open PRs", "url": "https://github.com/you/repo/pulls" }] }
```

`description` is the line under the name (without it, the description in the agent's own file is used). `links` become buttons that open in a new tab; only `http` and `https` addresses are shown. "Give a task" copies a request to paste into a Claude Code session: the office does not start work by itself. "Follow with the camera" is what a click on the row used to do.

**Buttons of your own.** A project can put buttons in the panel; each one runs one Node script of the project on this computer:

```json
"actions": [{ "id": "restart", "label": "Update and restart", "script": "tools/restart.mjs", "args": ["--quiet"], "restarts": true }]
```

The script must be inside the project folder and is run with the same Node as the server, never through a shell. The page sends only the action's `id`: what runs is decided by the file, and the script and its arguments are never sent to the page. `restarts: true` says the action stops and starts the office: the page then waits for the new server (on any of its ports) and reloads itself. The rules are in `plugin/office/actions.mjs`, covered by `node --test plugin/office/actions.test.mjs`.

The team comes from `team` in this file, otherwise from your project's `.claude/agents/*.md`, otherwise the three agents the plugin ships (`backend`, `frontend`, `devops`). Changes are picked up within two seconds: new roles get a room and walk in through the front door.

| Environment variable | Default | Meaning |
|---|---|---|
| `AGENT_OFFICE_PORT` | `4777` | First port to try; the next 13 are fallbacks |
| `AGENT_OFFICE_AUTOSTART` | `1` | Set to `0` to stop the server starting with each session |
| `AGENT_OFFICE_DEBUG` | — | Print every event the server receives |

### A picture office

A project can draw its office itself: one picture of a building, furniture cut into layers, and sheets of animated people. Name the folder in `.agent-office.json`:

```json
"scene": "office"
```

When that folder holds a `scene.json`, the page shows it in place of the drawn 3D building. Everything else stays: the team, the list, the cards, the events, errors, Simulation and Live. People sit at the desks the scene gives them, wait where it says the lounge is, walk along its routes, and are hidden by the furniture they walk behind. What a picture does not have is left out of the panel: boss mode, the camera, the sun and the premium office. The 3D engine is not loaded at all.

The pictures and their description are the project's and stay in it: the server gives the page the descriptions and pictures of that folder (`.json`, `.webp`, `.png`, `.jpg`) from `/scene/` and nothing else that lies there. A change to any of them reaches an open page within two seconds.

`scene.json` (`"format": "picture-office/1"`) names three more files of the folder and says who is where:

| Key | What it is |
|---|---|
| `kit` | A JSON file listing the pictures: the building (`base`), the furniture `layers` and free `sprites` as rectangles inside one image each, the people (`actors`: a sheet per look, the animations as frame ranges, the size a person is drawn), the `seats` at the picture's own chairs, and the rooms (`zones`) |
| `occluders` | Optional. A JSON file and a mask image: the outline of each piece of furniture and, column by column, where it stands on the floor. Someone whose feet are above that line is behind it |
| `arrangement` | Optional. `{ "disabled": [layer ids], "items": [{ "sprite", "x", "y", "scale", "flip" }] }`: layers switched off and free props added, as a layout editor saves them |
| `hidden` | Layers never drawn (a picture's own people, when the team takes their seats) |
| `nav` | The walking routes: `nodes` (`id: [x, y, size]`, the size a person has there) and `edges` between them |
| `places` | Where people are, by group: `manager`, `desks`, `spare` (a desk drawn with the person, for a team larger than the desks), `lounge`, `couch`, `coffee`, `meeting`. Each stands on a `node`; a `seat` (one of the kit's, or its own `at`, `size`, `clip`, `cover`) is drawn there in place of standing |
| `assign`, `cast` | Which role has which desk, and which look and name: `{ "backend": { "actor": "folio", "name": "Emma" } }`. Roles not named take what is left |
| `covers` | Walls and doors that are part of the building's picture: a polygon and its floor line, with `alpha` below 1 for glass |
| `entrance`, `title` | The node new people come in at, and the name in the panel |

Add `?plan=1` to the address to see the routes, the places and the floor lines drawn over the picture. The plan is built by `app/src/scene/plan.js` (`node --test test/scene-plan.test.mjs`), what the page may read by `plugin/office/scene.mjs` (`node --test plugin/office/scene.test.mjs`). [plaizcoins-hq](https://github.com/Playreally/plaizcoins-hq) has such an office.

### Location and the sky

The drawn office asks the browser for your location; if you decline it uses your IP's city ([ipapi.co](https://ipapi.co), [ipwho.is](https://ipwho.is)). Sunrise and sunset come from [sunrise-sunset.org](https://sunrise-sunset.org/api), and the sun's height is computed locally every 30 seconds. Pick **Day** or **Night** in the panel and no location is used at all. Nothing else leaves your machine.

### Tasks from the card

The office itself starts no work: "Give a task" copies a request for Claude Code. When the page is served by a server that answers `GET /hq/tasks?agent=<id>` with JSON, the card sends the task there instead and shows its answers and its pull request. Such a server must put its own sign-in in front of the office; [plaizcoins-hq](https://github.com/Playreally/plaizcoins-hq) is one.

### Settings from the office

The plain office shows a project; it does not change it. When the page is served by a server that answers `GET /hq/config` with JSON, a bar appears over the office, and its sheets change the project from there: **Team** (each person's name, look and desk, their role, when work goes to them, their instructions, model, effort and skills; add or remove a teammate), **Skills**, **Rules**, **Schedule** (tasks that start by themselves), **Usage** (tokens and estimated cost per person), **Office** (the furniture of a [picture office](#a-picture-office)) and **System**. A person's card gets an "Edit…" button, and each task shows what it used.

The office only sends fields; the server decides what they become (in [plaizcoins-hq](https://github.com/Playreally/plaizcoins-hq): one commit per change to the project's own repository). What the server must answer:

| Request | Answer |
| --- | --- |
| `GET /hq/config` | `{ team: [{ id, room, about, when, instructions, model, effort, skills, person: { name, actor }, desk }], manager: { person }, skills: [{ name, description, body, usedBy }], rules: { everyone, server }, defaults: { model, effort }, choices: { models, efforts, actors, desks }, arrangement: { disabled, items }, system: { commit, office, claude, repo } }`; with `schedule: { zone: { id, name }, hint, rows: [{ id, agent, text, days: ['mon'], time: '09:00', on, last: '2027-03-08' or null, next: <ms> or null }] }` the bar also gets **Schedule**, and a person's card their rows. `limits: { each, all }` there is how many one person and everyone may have; `talk: true` says that a change can be asked for in words (below) |
| `POST /hq/config/<kind>` with the fields of one change; kinds: `worker`, `worker-remove`, `skill`, `skill-remove`, `rules`, `arrangement`, `schedule` (a row; `{ id, on }` alone is its switch), `schedule-remove` | `{ ok, commit: { sha, url }, applied, unchanged, config }`, or `{ error }` with status 400 (refused), 409 (changed elsewhere meanwhile) |
| `GET /hq/config/history` | `{ commits: [{ sha, title, at, by, url }] }` |
| `GET /hq/usage` | `{ workers: { <id>: { tasks, cost, in, out, cacheRead, cacheWrite, models, last } }, total, since, kept }` |
| `POST /hq/logout` | ends the session; the page then opens `/hq/login` |

The same server may also keep a running log and a conversation with the manager. With `/hq/config` there, the side panel gives its place to the log, and the conversation opens over it with a click on the manager or on his button in the log (the error settings, the sound and the services move to **System**, and the office stays in Live). **Hide** in the log's title makes it a bar under the office, with the newest line and the manager's button, and **Open** brings it back; each device remembers its choice:

| Request | Answer |
| --- | --- |
| `GET /hq/chat` | `{ chat: null }`, or `{ chat: { id, state, now, usage, pr, more, ask, turns: [{ who, at, text, agent, task }] }, tasks }`. `who`: `you`, `agent` (the manager), `hq` (a note), `assign` (work handed to `agent` as `task`), `worker` (that work's answer) |
| `POST /hq/chat` `{ text }` | a message; it may be sent while he works |
| `POST /hq/chat/new` | starts over |
| `GET /hq/topics?agent=<id>` | the conversations with one person, the latest first: `{ topics: [{ id, title, at, state, chat, unread, news, scheduled, handed, aboutName, waiting, last }], about }`. With it the chat opens on this list, and everyone has a **Chat** button: on their card, and under their name on the department's. Without it (404) there is one chat, with the manager |
| `GET /hq/chat?topic=<id>` | that conversation, a task too, in the same shape; `earlier`: how many older messages were left out, and `&all=1` brings them |
| `topic` in `POST /hq/chat` and `/hq/chat/seen` | which conversation goes on: its id, or `new`. A topic that is a task (`chat: false`) goes on with `POST /hq/tasks/<id>/reply` |
| `GET /hq/activity?after=<n>` | `{ all, last, zone, items: [{ n, at, agent, kind, text, about, to }] }`: what was done after line `n`; with `after=0`, or a line the server does not know, everything it keeps and `all: true`. `kind`: `start`, `done`, `bad`, `pr`, `step`, `note`. `zone`: the time zone the times are shown in. Asked every 2.5 seconds while the page is looked at. Without it the panel shows what the page has seen since it was opened |
| `GET /hq/tasks?agents=a,b` | the tasks of several people; `about: [{ id, name, hint }]` in the answer offers what a task can be about, sent back as `about` |

**Speaking instead of typing.** Every message box has a microphone where the browser has speech recognition (Chrome, Edge, Safari) and the office is open over `https` or on `127.0.0.1`. What is heard is added to the text while you speak, in Hebrew (the default) or English; you send it yourself. The recognition is the browser's own, so the sound may go to its maker (Google, Apple or Microsoft); the office's server never gets it. A proxy in front of the office must not forbid it with `Permissions-Policy: microphone=()`.

**Files and pictures.** When the answers of `GET /hq/tasks`, `/hq/tasks/<id>` and `/hq/chat` also say `files: { most, atOnce }` (bytes in one file, files in one message), every message box gets a paperclip, and takes pasted and dropped files:

| Request | Answer |
| --- | --- |
| `POST /hq/files?name=<name>` with the file as the body | `{ file: { id, name, type, size } }` |
| `GET /hq/files/<id>` | the file. Show only plain pictures in the browser and give the rest as a download: a page or an SVG would run on the office's own address |
| `files: [<id>]` in `POST /hq/tasks`, `/hq/tasks/<id>/reply` and `/hq/chat` | adds them to the message; `text` may then be empty. The turn comes back with `files: [{ id, name, type, size }]` |

**The task board.** With `/hq/board` there, the bar gets a **Task board** button that counts what runs, what waits for you and what was done today, and a department's card shows its numbers, each person's progress and its tasks as rows. A row has one button: **Approve** for a plain change, **Review** for one marked `careful`. Progress is shown in percent only when the worker keeps a list of steps.

| Request | Answer |
| --- | --- |
| `GET /hq/board` | `{ tasks: [{ id, agent, title, state, now, created, updated, since, answered, took, last, cost, steps: { total, done } or null, scheduled, handled, pr, more, ask }] }`; a PR here also has `approved` and `careful` |
| `GET /hq/tasks/<id>` | `{ task }`, with its conversation |
| `POST /hq/tasks/<id>/approve` `{ number, repo, sha }` | runs CI and merges when it passes on that commit; `unapprove` takes it back |
| `POST /hq/tasks/<id>/handled` | it no longer waits for you; the PR stays open |

**Answers waiting to be read.** When `GET /hq/board` also says `reads: true`, a finished answer stays unread until you deal with it: a counter in the bar opens the list, a 💬 stands over the desk of whoever answered, the tab's title shows the number, and a soft sound plays for a new one (switched off in the list, or under **System**, for that browser). Each answer can be marked read, followed up, or made into a task for someone else with the answer attached. Opening one does not mark it. The server keeps what was read, so every device agrees; only the signed-in page should be able to change it, never a worker.

| Request | Answer |
| --- | --- |
| `GET /hq/board` | as above, with `reads: true`, and `unread: true` in a task whose last answer (at `answered`) was not read. A page in the background asks for `?cached=1`: answer from what is known, without asking GitHub |
| `POST /hq/read` `{ answers: [{ id, at }] }` | marks these answers, each named by its task and its `answered`; a newer one stays unread |
| `answer: { task, at }` in `POST /hq/tasks` | the new task gets that answer along, which is then read. Its first turn comes back with `quote: { task, agent, title, text }` |
| `news` in `chat` of `GET /hq/chat` | the time of the last answer or report that was not on the screen yet, or null: a dot marks the manager, also while the chat is closed. `POST /hq/chat/seen` `{ at }` clears it |

**A change to the schedule, in words.** With `schedule.talk` in `GET /hq/config`, a row and "Add" open a conversation with whoever does it; the form stays as a second way. The worker answers with a proposal, and the conversation shows it as a card: what the row was, what it becomes, and a button. Nothing is saved without that click, and the server must see to it that a worker cannot make it himself: what he reads may be written to mislead him, and a scheduled task runs with nobody watching.

| Request | Answer |
| --- | --- |
| `plan: 'new'` or `plan: <row id>` in `POST /hq/tasks` | a task that is about a new row, or about that one; it comes back with the task |
| `proposals: [{ id, what: 'add' or 'change' or 'remove', was, becomes, stale }]` in a task, in the chat and on the board | `was` and `becomes` are rows `{ id, agent, text, days, time, on }`, or null. `stale`: the row is not what it was when this was proposed |
| `POST /hq/tasks/<id>/confirm` `{ proposal: <id> }` | saves exactly that proposal; 409 when it is stale or a newer one took its place. `dismiss` drops it |
| `mails: [{ id, from, reply, to, cc, bcc, subject, body, signature, about, state, error, question }]` in a task, in the chat and on the board | mail a worker wrote in your name. `state`: `waiting`, `asking` (the mail server's own `question: { message, title, options: [{ id, label }] }`), `sending`, or `unsure` (it may have gone out) |
| `POST /hq/tasks/<id>/send` `{ mail: <id>, choice }` | sends exactly that mail; `choice` answers the question. `discard` drops it |

**Outside tools.** With `/hq/connections` there, a department's card shows its tools and connects more over MCP (sign in, a token, or open). The server keeps the tokens and never sends one back.

| Request | Answer |
| --- | --- |
| `GET /hq/connections` | `{ builtin: [{ id, name, about, agents }], connections: [{ id, name, url, depts, access, auth, state, error, tools: [{ name, about, readOnly }], usable }], presets: [{ name, url, auth, client, hint }], redirect }` |
| `POST /hq/connections` `{ name, url, auth, token, clientId, clientSecret, access, depts }` | the same, with `connection` |
| `POST /hq/connections/<id>/change`, `check`, `remove` | the same |
| `POST /hq/connections/<id>/sign-in` `{ dept }` | `{ url }` to open; the server comes back to `/?dept=<name>&tools=<id>`, or `/?connect=<what went wrong>` |

**Departments.** A role may have a `dept` (in `.agent-office.json`, or under Team). In a picture office every desk then has a plate with its role, and every department a sign; a click on a sign opens the department: its people, a place to write to them, what waits, what runs and what was done.

`choices.actors` and `choices.desks` may be empty (an office that is not a picture office): looks and desks are then not offered. The code is in `app/src/manage.js`, `Header.jsx` and `Manage.jsx`; the sheets are loaded only when one is opened.

### Who can talk to the server

The server listens on loopback only, and it answers only pages opened from this computer: the office itself, or a dev server on `localhost` / `127.0.0.1`. A page of any other website that asks for `/events`, `/event`, `/team` or `/health` gets `403`, and so does a request that reaches the server under a name other than `127.0.0.1`, `localhost` or `[::1]` (DNS rebinding). Hooks, `ctl.mjs`, `run.mjs` and `curl` are not affected. The rules are in `plugin/office/origin.mjs`, covered by `node --test plugin/office/origin.test.mjs`. One thing no longer works: an office page opened straight from a file (`file://…/index.html`) cannot connect; open it from the server's address instead.

## Troubleshooting

**The office doesn't open / the panel says "Server not found".**
Run `/agent-office:doctor` in Claude (or `node plugin/office/ctl.mjs doctor`). It checks which address answers, whether port 4777 is free, taken or reserved by Windows, shows the server log and tells you what to do.

The server is built to find a working address by itself: it listens on `127.0.0.1` (also `[::1]`), and if port 4777 is taken by another program or reserved by Windows (Hyper-V, WSL and Docker reserve port ranges) it moves to 4778, 4779 … 4790, then any free port. The address it picked is saved in `<temp>/agent-office/server.json`, and the hooks, commands and the browser page find it from there. `/agent-office:office` always prints the address in use plus an alternative (`localhost`).

**`Cannot find module …ctl.mjs`.**
Check the path is relative to where you are. Inside the repository folder it's `node plugin/office/ctl.mjs start` (on Windows `node plugin\office\ctl.mjs start`).

**A console window flashes every few seconds on Windows.**
Fixed in 1.1.1. Stop the old server (`node plugin\office\ctl.mjs stop`), then reinstall the plugin:
```
claude plugin uninstall agent-office@agent-office
claude plugin marketplace update agent-office
claude plugin install agent-office@agent-office
```

**I want a fixed port.**
Set `AGENT_OFFICE_PORT` before starting Claude; the server tries that port first and the next ones after it.

**A container is mapped to the wrong agent.**
Add it to `containers` in `.agent-office.json`.

## How it works

```
Claude Code / Codex hooks ──┐
docker ps / logs ───────────┼──> plugin/office/server.mjs (127.0.0.1:4777) ──SSE──> 3D office in your browser
run.mjs, log files ─────────┘
```

```
app/      React + Three.js (React Three Fiber) source of the office
plugin/   the plugin: hooks (Claude Code: hooks.json, Codex: codex.json), agents, commands, server and the built UI
test/     tests for the Codex adapter
docs/     documentation site (GitHub Pages) and screenshots
```

## Develop

```bash
cd app
npm install
npm run dev                         # interface with hot reload at http://localhost:5173
node ../plugin/office/server.mjs    # in a second terminal
npm run build                       # writes the production interface to plugin/ui — commit it

cd ../premium-app                   # the premium office (needs your converted models for anything but the UI)
npm install && npm run build        # writes plugin/ui-premium — commit it
claude plugin validate ../plugin
node --test ../test/codex.test.mjs ../plugin/office/severity.test.mjs   # adapter and severity tests
```

Load your working copy without a marketplace: `claude --plugin-dir ./plugin`.

To publish the documentation site, enable GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / `/docs`**.

## License

[MIT](LICENSE)
