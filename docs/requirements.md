# Requirements

What the app does, with the test that checks each one. A feature is added here in the same pull request that adds it, and `test/requirements.test.js` checks that every test named here exists.

| Area | What it does | Test |
|------|--------------|------|
| Frame | Opens with Player and Queue in the rail, and Settings with Update and Credits | `e2e/frame.spec.js`: the app opens with Player and Queue in the rail, and Settings with Update and Credits |
| Frame | The page can't reach Node | `e2e/frame.spec.js`: the page has the kit's bridge and the app's own, and no Node |
| Frame | The accent is readable in light and dark | `test/kit.test.js`: the accent meets WCAG 2.2 AA in both themes |
| Settings | 1.2.6's settings are carried over once | `e2e/settings.spec.js`: 1.2.6's settings are there after the update, and are carried over once |
| Settings | A second launch never touches the settings file | `e2e/settings.spec.js`: a second launch never reads or writes the settings |
| Settings | A damaged settings file doesn't stop the app opening | `e2e/settings.spec.js`: the app opens with its defaults when the settings file is damaged, and keeps the file |
| Opening | Plays a song opened from the file manager | `e2e/opening.spec.js`: a song opened from the file manager plays |
| Opening | Plays a video opened from the file manager | `e2e/opening.spec.js`: a video opened from the file manager plays |
| Opening | Takes a relative path in a command | `e2e/opening.spec.js`: a file named by a relative path in a typed command plays |
| Opening | A second launch plays in the window already open | `e2e/opening.spec.js`: a second launch plays its file in the window already open, from the folder it ran in |
| Opening | Takes `file://` addresses | `e2e/opening.spec.js`: a file:// address plays, with a % code or a % in the name |
| Opening | Takes names with special characters | `e2e/opening.spec.js`: names with #, %, & and accents play |
| Opening | Takes other capitals on Windows | `e2e/opening.spec.js`: on Windows, a file named with other capitals plays under its real name |
| Opening | Takes `\\?\` paths on Windows | `e2e/opening.spec.js`: on Windows, a \\?\ path plays |
| Opening | Plays a dropped file | `e2e/opening.spec.js`: dropped files play the first |
| Opening | Takes a drop on any section, and tries songs and videos first | `e2e/opening.spec.js`: a file dropped on another section plays, and the cover with it doesn't |
| Opening | Open File plays the file chosen, and remembers its folder | `e2e/opening.spec.js`: Open File in the menu plays the file chosen, and opens in that folder next time |
| Opening | Says when a file isn't there | `e2e/opening.spec.js`: a file that isn't there says so, and leaves what's playing alone |
| Playing | Says when a file can't be played | `e2e/opening.spec.js`: a file that can't be played says so, and the next one plays |
| Playing | Plays, pauses and moves through a file | `e2e/opening.spec.js`: a file can be paused, played on and moved through from the keyboard |
