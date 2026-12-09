PR: 191
The d12 check "a game's header fits the screen" opened the first live NBA game, so it failed whenever the live schedule had no NBA game or the feed couldn't be reached.
It now runs on a fixed slate: one Lakers v Celtics game tonight, served by `_player_stub.js` only when a test asks for `slate: true`.
Tests only. The app is unchanged.
