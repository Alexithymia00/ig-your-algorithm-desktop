# Your Algorithm for Instagram Desktop

A lightweight Chrome Extension (Manifest V3) that brings Instagram mobile's **Your algorithm** topic bar and preference modal to `instagram.com/explore/` and `instagram.com/reels/`.

## Installation (Chrome / Edge / Brave)
1. Unzip this folder anywhere on your computer.
2. Open `chrome://extensions` in your browser.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped `ig-your-algorithm-ext` folder.
5. Open or refresh `https://www.instagram.com/explore/` or `https://www.instagram.com/reels/`.

## Features
- **Top Topic Bar**: Horizontal scrollable topic chips directly below the Search bar on `/explore/` and docked cleanly above the player on `/reels/`.
- **Your Algorithm Modal**: Recreates the mobile UI—dynamic *"Lately you've been into..."* summary, **What you want to see more of**, editable (`✏️`) and suggested (`+`) pills, **See more**, **+ Add**, and **What you want to see less of**.
- **Client-Side Feed Filtering**: Automatically blurs or hides Explore tiles and Reels matching your "See less of" topics, badges matching "See more of" items, and lets you filter by clicking any topic pill (or `Shift+Click` to search Instagram for that topic).
