# Horizon Draw

A car roller for Forza Horizon 6 challenges with up to four players.

[Open Horizon Draw](https://kuufi.github.io/fh6-carroller/)

## How to play

1. Choose one to four players. Add names if you like.
2. Pick a stock class or leave it on **All classes**. Clear **Include premium cars** to exclude cars marked as add-ons in the official roster.
3. Check **Roll race type** if you also want a road, street, dirt, cross-country, or drag race. Roll to draw a different car for each player. Use **Reroll** on a player's card if their car is unavailable.
4. Copy the result link and send it to the group. Copy a fresh link after any reroll to share the updated lineup.

Existing single-car result links still open. The site stores the lineup in the shared URL fragment.

## Run locally

Open `index.html` in a browser. The site uses plain HTML, CSS, and JavaScript with no dependencies or build step. GitHub Pages serves the root of `main`.

## Car data

The roster is a snapshot of the [official Forza Horizon 6 car list](https://forza.net/fh6cars), including 681 entries and their listed add-ons. Some entries are announced seasonal rewards. Keep the official model names in `cars.js` stable when updating data so old result links can still resolve.

Horizon Draw is an unofficial fan tool.

## Live rooms and recent rolls

Choose **Create room**, then send friends the room code or use **Copy room link**. They can join without an account and see each player's car when the host rolls or rerolls. Rooms expire after seven days without a roll. Use nicknames if you want to keep real names out of the room.

Each room shows its last five rolls and rerolls. Outside a room, the last five are stored in the browser.

This site was made with AI.
