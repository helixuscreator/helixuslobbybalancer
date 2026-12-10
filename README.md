# HelixusLobbyBalancer

HelixusLobbyBalancer helps organize 0 A.D. multiplayer lobbies and automate match setup. Most features run automatically; players and the host can use the lobby chat to interact with specific features.

## Automatic features

### Rating-based team balancing

When all active player slots are occupied, the mod calculates a team split with the closest possible total player ratings while keeping team sizes as even as possible.

Ratings are read from the end of player names in parentheses or square brackets, for example `PlayerName (1500)` or `PlayerName [1500]`. If no rating can be read, the mod uses **1000** as the default rating.

For an odd number of players, Team 1 receives one more player than Team 2. Automatic player rearrangement is skipped on scenario maps.

**How to control it:** No chat input is needed. The host can disable it with `/autoteam off` and enable it again with `/autoteam on`.

### Automatic team colors

The mod assigns colors from 0 A.D.'s native player-color palette:

- **Team 1:** Blue, light blue, cyan, turquoise/mint
- **Team 2:** Dark magenta, red, orange, yellow

**How to control it:** Team colors use the same switch as automatic team balancing: `/autoteam off` disables both, and `/autoteam on` enables both.

### Welcome messages and civilization selection

When a new player joins the game setup lobby, the mod can send a welcome message and a list of available civilization choices.

Each player can select a civilization by sending its number or name as a normal lobby chat message. The selection applies to the sender's own player slot.

| Chat message | Civilization |
|---|---|
| `1` or `Athenians` | Athenians |
| `2` or `Britons` | Britons |
| `3` or `Carthaginians` | Carthaginians |
| `4` or `Gauls` | Gauls |
| `5` or `Germans` | Germans |
| `6` or `Han` | Han |
| `7` or `Iberians` | Iberians |
| `8` or `Kushites` | Kushites |
| `9` or `Macedonians` | Macedonians |
| `10` or `Mauryans` | Mauryans |
| `11` or `Persians` | Persians |
| `12` or `Ptolemies` | Ptolemies |
| `13` or `Romans` | Romans |
| `14` or `Seleucids` | Seleucids |
| `15` or `Spartans` | Spartans |
| `16`, `Random`, or `rnd` | Random civilization |

The mod also recognizes some common alternative names. If a civilization is not available in the current setup, it reports that in chat instead of changing the player's selection.

### Ready checks and automatic game start

The mod checks that at least **2 players** are present, all active player slots are occupied, and all human players are ready. AI players count as ready.

When all conditions are met, a **30-second countdown** starts by default. The mod announces selected remaining times in chat and checks readiness again immediately before starting the game.

If all slots are occupied but one or more human players are not ready, the mod sends a reminder every **10 seconds** by default.

**How to control it:** The host can disable the countdown, automatic start, and ready reminders with `/autostart off`. Use `/autostart on` to enable automatic starting again.

### In-game start announcements

After the match starts, the host automatically sends a thank-you message followed by a separate summary of the detected victory conditions. Depending on the game settings, this can include Conquest, Wonder, Relic, Regicide, Score, or Time Limit victory. If the conditions cannot be read, the message directs players to the map's Objectives panel.

### Chat message colors

The mod gives its own game-setup chat messages different colors:

- **Green:** Welcome and civilization messages
- **Orange:** Countdown announcements
- **Red:** Ready reminders and host-command replies

In the multiplayer lobby, kick and ban system messages are also displayed in red. This is only a visual change; the mod does not add kick, ban, or mute commands.

## Host chat commands

Enter these commands in the **game setup lobby chat**. They are only accepted when sent by the host/controller.

| Command | Effect |
|---|---|
| `/autoteam off` | Disables automatic team balancing and automatic team colors. |
| `/autoteam on` | Enables automatic team balancing and automatic team colors. |
| `/autostart off` | Disables ready reminders, the countdown, and automatic game start. |
| `/autostart on` | Enables automatic game start again. |

These commands change the behavior for the current lobby session.
