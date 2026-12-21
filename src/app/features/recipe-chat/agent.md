# Recipe Chat Feature Agent Instructions

## Purpose

This feature owns the interactive recipe chat experience and its chat-specific UI behavior.

## Default Agent Mode

Use `Feature Builder` and `UI Steward`.

## Coding Rules

- The backend runs either the AI agent or the rule-based chat (config flag `Ai:Agent:Enabled`). Ask the hub with `GetChatMode()` and use `SendAgentMessage` only in agent mode; keep `SendMessage` working for basic mode and older servers.
- Writes (save to plan, shopping list, log meal) never happen from a model reply. They arrive as `ConfirmAction` cards and run only after the user presses Confirm (`ConfirmAction(actionId)`); Cancel calls `RejectAction`.
- Be honest about the model: in agent mode say answers are AI-generated and may be wrong; in basic mode do not imply AI.
- Loading, typing, and scroll behavior should support reading comfort, not just message delivery.
- Do not force-scroll users to the bottom if they have intentionally moved upward to read older messages.

## Integration Rules

- If auth token handling changes, verify hub or chat connection behavior.
- If message shape changes, verify the UI service, page state, and branding copy together.
- Hub events are additive: `ReceiveMessage`/`ReceiveRecipe` stay the final reply and recipe cards; `ReceiveDelta`, `ToolStatus`, `ConfirmAction`, `ActionResult` and `ReceiveMode` are agent-only. The Flutter app consumes the same hub, so do not rename events.

## Learned Constraints

- Auto-scroll rules must respect user intent or the chat becomes frustrating during longer sessions.
- The final `ReceiveMessage` replaces the streamed text: the server may append an allergy warning the stream did not contain.
- The agent session id lives in `sessionStorage` per user; clearing the chat also clears it so the next message starts a fresh server session.
- Bot replies render through the shared `fb-typewriter` (`shared/components/typewriter`), also used by the AI coach panel. Rows are tracked by `createdAt|sender` so streamed updates keep their typing state; messages present when the page opens are settled in `ChatRevealTracker` and render instantly. Replies type one at a time and recipe/action cards show only after the text finishes. Typing updates run outside Angular, so scroll-following goes through the `(progress)` output, not change detection.
- Replies render Markdown through `fb-typewriter [markdown]` (`shared/components/typewriter/chat-markdown.ts`): a parsed tree built into DOM nodes, never `innerHTML`. Links survive only for https on foodbot.ng. Fenced or bare JSON that looks like a tool call (`recipe_ids`, `tool_calls`...) is hidden as defence in depth.
- A turn never leaves the typing dots spinning: `sendMessage` starts a turn, every delta or tool status restarts a 60 s idle timer (`TURN_IDLE_TIMEOUT_MS`), and the turn ends on the invoke result. If the invoke fails, the timer fires, or the invoke returns while a reply is still streaming (a normal turn always sends its final `ReceiveMessage` first), the reply keeps its text and gets `stopped: true`, which shows "Chef Kora stopped — try again" with Send again. A plan-limit error only toasts.
- Basic mode is the database chat, not AI: no "AI" copy, no tool status, no action cards. `ReceiveSuggestions(string[])` fills `suggestions` (max 4); a new turn clears them and the page shows them as chips under the latest reply only, with starter chips on an empty chat.
- Chef Kora's replies are plain text (`.chat-reply`, 70ch), not a bubble; the user's messages keep `.chat-bubble`. Every `ReceiveRecipe` of a turn is added to that turn's reply as `recipes[]` and renders as one stack/2-column grid; older saved messages may still carry a single `recipe`.
