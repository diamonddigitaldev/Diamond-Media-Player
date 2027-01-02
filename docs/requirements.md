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
| Opening | A song opened straight after another at launch plays from its start | `e2e/controls.spec.js`: of two songs opened straight after launch, the second plays from its start |
| Opening | The empty view is the drop area, and a file dragged over one that's playing shows where it lands | `e2e/full-screen.spec.js`: the empty view is the drop zone, and a file dragged over one that's playing lights it |
| Playing | Plays, pauses and moves through a song or video with the mouse, and shows its name, kind and size | `e2e/controls.spec.js`: a song plays, pauses and is moved through with the mouse |
| Playing | The same for a video | `e2e/controls.spec.js`: a video plays, pauses and is moved through with the mouse |
| Playing | Plays and moves through a song from the keyboard, and every control is reached with Tab | `e2e/controls.spec.js`: a song is played and moved through from the keyboard |
| Playing | The same for a video | `e2e/controls.spec.js`: a video is played and moved through from the keyboard |
| Playing | Holding Space is one press | `e2e/controls.spec.js`: holding Space plays or pauses once |
| Playing | Space does nothing with no file open | `e2e/controls.spec.js`: Space does nothing until a file is open, and there are no controls |
| Playing | A song that ends goes back to its start, paused | `e2e/controls.spec.js`: a song that ends goes back to its start, ready to play again |
| Playing | The same for a video | `e2e/controls.spec.js`: a video that ends goes back to its start, ready to play again |
| Playing | The position slider can be dragged to the end and back | `e2e/controls.spec.js`: the position slider can be dragged to the end and back, and a file let go there goes to its start |
| Playing | The right arrow held down stops at the end | `e2e/controls.spec.js`: the right arrow held past the end stops at the file's start |
| Playing | On Repeat, a file moved to its end plays again | `e2e/controls.spec.js`: on Repeat, a file moved to its end plays on from its start |
| Playing | A paused song let go at its end goes to its start | `e2e/controls.spec.js`: a paused song let go at its end goes to its start the first time |
| Playing | End held on the position slider stops at the start | `e2e/controls.spec.js`: End held on the position slider goes to the end and stops at the start |
| Playing | End held on the position slider goes round once on Repeat | `e2e/controls.spec.js`: End held on the position slider goes round once on Repeat |
| Playing | A song played again while the slider is held carries on | `e2e/controls.spec.js`: a song played again while the slider is held at its end carries on when it's let go |
| Playing | A song longer than it first seemed keeps its place | `e2e/controls.spec.js`: a song longer than it first seemed keeps its place when the slider is pressed near its end |
| Playing | A file with nothing in it stops | `e2e/controls.spec.js`: a file with nothing in it doesn't play over and over |
| Playing | Repeat plays a file again, and is kept | `e2e/controls.spec.js`: Repeat plays a file again, and is kept |
| Playing | The controls are there in every section, and the arrow keys work in Player only | `e2e/controls.spec.js`: the controls stay under every section, and the arrow keys are the Player's |
| Playing | A file that can't be played offers Play Next | `e2e/controls.spec.js`: a file that can't be played can't be moved through, and Play Next goes on |
| Playing | A file that can't be played offers Show in Folder | `e2e/controls.spec.js`: Show in Folder shows the file that can't be played |
| Volume | Changes with the slider and the arrow keys, down to silence, and is kept | `e2e/controls.spec.js`: the volume is changed with the slider and the arrow keys, and is kept |
| Volume | Mute, and Unmute at the same volume | `e2e/controls.spec.js`: Mute silences the player, and Unmute brings its volume back |
| Folder | Next and Previous go by name, with 2 before 10 | `test/folder.test.js`: a folder's songs and videos are in order of name, with 2 before 10 |
| Folder | Next and Previous stop at the ends of the folder | `e2e/controls.spec.js`: Next and Previous go through the folder by name, and stop at its ends |
| Folder | Every quick press of Next counts | `test/opening.test.js`: Next and Previous go by name through the folder, and every quick press counts |
| Folder | Files added or deleted since are noticed | `test/opening.test.js`: Next and Previous see files that have come and gone since |
| Folder | Next comes on when a file is added, once the window has the focus again | `e2e/controls.spec.js`: Next comes on for a file added to the folder, once the window has the focus again |
| Folder | Next never replaces a file opened after it was pressed | `test/opening.test.js`: Next never replaces a file opened after it was pressed |
| Folder | A file that can't be opened doesn't stop Next | `test/opening.test.js`: a file that can't be opened doesn't cost Next its turn |
| Playing | A paused file stays paused while its position is dragged | `e2e/controls.spec.js`: a paused file dragged to the end and back stays paused |
| Folder | A folder that never answers doesn't hold up another | `test/opening.test.js`: a folder that never answers doesn't hold up a file opened after it |
| Folder | A folder that can't be read for a moment changes nothing | `test/opening.test.js`: a folder that can't be read for a moment leaves Next and Previous as they were |
| Media keys | Windows shows the file's name, and its buttons work | `e2e/media-keys.spec.js`: Windows shows the file's name, and its buttons play, pause and go through the folder |
| Media keys | Short files are there, and so is one that has ended or is muted | `e2e/media-keys.spec.js`: a short file that has ended or is muted stays in Windows' media controls |
| Media keys | Songs opened one after another are all there | `e2e/media-keys.spec.js`: songs opened one after another are all in Windows' media controls |
| Media keys | The player stays there from one song to the next, and when one ends | `e2e/media-keys.spec.js`: the player never leaves Windows' media controls between songs, or when one ends |
| Media keys | Windows shows how far the song is, and can move it | `e2e/media-keys.spec.js`: Windows shows how far the song is, and can move it, playing or paused |
| Media keys | A file that can't be played isn't shown as playing, and Next still works there | `e2e/media-keys.spec.js`: a file that can't be played isn't shown as playing, and Windows can still go on from it |
| Playing | A song let go as it reaches its end stops at its start | `e2e/controls.spec.js`: a song let go just as it reaches its end stops at its start |
| Full screen | F11 fills the screen with the picture, and the controls float 20 pixels inside its edges | `e2e/full-screen.spec.js`: F11 fills the screen with the picture, the controls float over it, and F11 goes back |
| Full screen | Over a video, the controls hide when the mouse is still | `e2e/full-screen.spec.js`: over a video in full screen, the controls go when the mouse is still, and come back when it moves or the video pauses |
| Full screen | The controls hide over a video that was slow to load | `e2e/full-screen.spec.js`: the controls hide over a video that was slow to load |
| Full screen | The controls slide out of sight and back | `e2e/full-screen.spec.js`: the controls slide out of sight and back |
| Full screen | A click on a video hides or shows the controls | `e2e/full-screen.spec.js`: a click on a video in full screen hides the controls, and another shows them |
| Full screen | Escape hides the controls over a video, then leaves | `e2e/full-screen.spec.js`: Escape hides the controls over a video, then leaves full screen |
| Full screen | A song keeps its controls, and Escape leaves at once | `e2e/full-screen.spec.js`: a song keeps its controls in full screen, after a video that hid them too, and Escape leaves |
| Full screen | In a window, the controls never hide | `e2e/full-screen.spec.js`: in a window, a video keeps its controls |
| Layout | The drop area, the picture and the controls share their edges with the title and the last button | `e2e/full-screen.spec.js`: the drop area, the picture and the controls share their edges with the title and the last button, at three widths |
| Sound | Changing speed or pitch leaves no gap in a song | `e2e/sound.spec.js`: changing speed and pitch leaves no gap in a song |
| Sound | The same for a video | `e2e/sound.spec.js`: changing speed and pitch leaves no gap in a video |
| Sound | Changing speed or pitch skips and repeats nothing | `e2e/sound.spec.js`: changing speed and pitch skips and repeats nothing |
| Sound | Jumping and dragging leave no gap in a song | `e2e/sound.spec.js`: moving through a song leaves no gap, at the defaults |
| Sound | The same at another speed and pitch | `e2e/sound.spec.js`: moving through a song leaves no gap, at another speed and pitch |
| Sound | Jumping and dragging leave no gap in a video | `e2e/sound.spec.js`: moving through a video leaves no gap, at the defaults |
| Sound | The same at another speed and pitch | `e2e/sound.spec.js`: moving through a video leaves no gap, at another speed and pitch |
| Sound | A setting changed during a video never interrupts its sound | `e2e/sound.spec.js`: nothing is connected or taken away while a video plays and its settings change |
| Sound | Mute is silent, and Play after Pause has no gap | `e2e/sound.spec.js`: Mute and pause are silent, and a song paused plays on with no gap |
| Sound | Nothing of the old place is heard after a move while paused | `e2e/sound.spec.js`: a paused song moved elsewhere plays nothing of the old place |
| Sound | The last of a song is heard | `e2e/sound.spec.js`: the last of a song is heard, and then nothing runs |
| Sound | The pitch moves by as much as asked | `test/speed-pitch.test.js`: the pitch moves by as much as asked, and the change makes no gap or pop |
| Sound | At the defaults, the sound isn't changed | `test/speed-pitch.test.js`: at the defaults, what comes out is what went in, a tenth of a second later |
| Speed and pitch | Changed with sliders, and kept for the next file and launch | `e2e/speed.spec.js`: speed and pitch are changed with their sliders, and are there for the next file and the next launch |
| Speed and pitch | Each moves the other when Pitch follows speed is on | `e2e/speed.spec.js`: with Pitch follows speed on, each moves the other, as on a record |
| Speed and pitch | Reset puts both back | `e2e/speed.spec.js`: Reset puts speed and pitch back, and leaves the switch |
| Speed and pitch | Clicking a number changes nothing | `e2e/speed.spec.js`: clicking a number and then elsewhere changes nothing |
| Speed and pitch | Numbers can be typed | `e2e/speed.spec.js`: speed and pitch can be typed, and Escape puts the number back |
| Speed and pitch | The panel closes with its button, Escape or a click elsewhere | `e2e/speed.spec.js`: the panel closes with its button, Escape or a click elsewhere, and not when a slider is let go outside it |
| Speed and pitch | The panel works from the keyboard | `e2e/speed.spec.js`: the panel is used from the keyboard, and its arrow keys don't move the file |
| Speed and pitch | In full screen, the controls stay while the panel is open | `e2e/speed.spec.js`: in full screen the controls stay while the panel is open, and Escape closes only the panel |
| Sound | A file that ends soon after a move isn't held past its end | `e2e/sound.spec.js`: a file moved to just before its end isn't held past it, or heard again on Play |
| Sound | Files still play if the processor can't load | `e2e/sound.spec.js`: without the processor, files still play, and their speed still changes |
| Sound | A change of speed never gives a burst at the wrong pitch | `test/speed-pitch.test.js`: a change of speed is corrected as it's heard, not before |
| Sound | Silence in a file is left alone | `test/speed-pitch.test.js`: silence that's the file's own is left alone soon after a start, and a moment after a jump |
| Sound | A jump on a slow drive leaves no more gaps than a quick one | `test/speed-pitch.test.js`: both silences of a slow jump are filled |
| Sound | Jumps one straight after another leave no gap | `test/speed-pitch.test.js`: a jump straight after another goes on with the sound held, not the faint start of an MP3 |
