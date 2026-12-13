# Horizon Draw

A car roller for Forza Horizon 4, 5, and 6 challenges with up to four players.

[Open Horizon Draw](https://kuufi.github.io/fh6-carroller/)

## How to play

1. Pick FH4, FH5, or FH6, then choose one to four players. Add names if you like.
2. Pick a stock class or leave it on **All classes**. Clear **Include premium cars** to exclude cars marked as add-ons in the official roster.
3. Check **Roll race type** if you also want a road, street, dirt, cross-country, or drag race. Roll to draw a different car for each player. Use **Reroll** on a player's card if their car is unavailable.
4. Copy the result link and send it to the group. Copy a fresh link after any reroll to share the updated lineup.

Existing single-car result links still open. The site stores the lineup in the shared URL fragment.

## Run locally

Open `index.html` in a browser. The site uses plain HTML, CSS, and JavaScript with no dependencies or build step. GitHub Pages serves the root of `main`.

## Car data

| Game | Cars | Roster and stock-class sources |
| --- | ---: | --- |
| Horizon 4 | 752 | [ManteoMax](https://manteomax.com/), excluding the developer-only Owen’s Edition |
| Horizon 5 | 902 | [Official roster](https://forza.net/fh5cars) and [ManteoMax](https://manteomax.com/) stock classes |
| Horizon 6 | 681 | [Official roster snapshot](https://forza.net/fh6cars), including announced seasonal rewards |

Keep model names stable when updating roster data so old result links can still resolve. Room links carry the selected game. Local roll history is kept separately for each game.

Horizon Draw is an unofficial fan tool.

## Live rooms and recent rolls

Choose **Create room**. Open **Room settings** to change player names and count, car filters, race-type rolls, and scoring options. Changes apply to the next draw, and the menu can be collapsed while you play. Then send friends the room code or use **Copy room link**. They can join without an account and see each player's car when the host rolls or rerolls. Rooms expire after seven days without a roll. Use nicknames if you want to keep real names out of the room.

Each room shows its last five rolls and rerolls. The host can choose **Reset room** in **Room settings** to clear the lineup, roll history, and scores while keeping the code and room options. Outside a room, the last five are stored in the browser.

This site was made with AI.

## Score a challenge

Turn on **Count points**. After a race, select each player's finishing position and choose **Record finish**. The first finisher gets one point per opponent they beat, and last place gets zero. Only the host can record or reset scores in a room. Totals update in live rooms and stay in the local browser for offline play. Scoring starts off. Turn it off any time to hide the scoreboard and unlock the player lineup. Totals resume for the same lineup, or start fresh after you roll for different players.

Enable **Last place gets a free reroll** to give each player tied for last one optional car reroll per new lineup, as long as they trail the leader. The highlighted button goes away after use or once the finish is recorded. Replacing an unavailable car is still available separately.

New rooms use four-letter codes. Existing eight-character codes still work until their rooms expire. Race types animate alongside the car draw, and drag racing has a 1% chance.

The car cards and roster show stock class and Performance Index together in a color-coded badge.
