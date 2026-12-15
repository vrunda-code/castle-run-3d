# Character + animations (Mixamo)

The scene swaps the placeholder mannequin for the real athlete as soon as these files exist.
Reload the page after adding them; nothing else to configure.

```
public/models/athlete.fbx          <- the character, "With Skin", T-pose
public/models/anims/<name>.fbx      <- one file per clip, "Without Skin"
```

`.glb` / `.gltf` work too (same names), e.g. if you export from Blender.

## 1. Character

mixamo.com → Characters → pick a realistic athlete (for example **Bryce**, **Kaya**, **Remy**,
or upload your own Blender character for auto-rigging) → Download:

- Format: **FBX Binary (.fbx)**
- Skin: **With Skin**
- Pose: **T-pose**

Save it as `public/models/athlete.fbx`.

## 2. Animations

For each row, search Mixamo, select it **on the same character**, tick **In Place** when the option
exists, and download as **FBX Binary, Without Skin, 30 fps**. Save with the exact file name.

| File name           | Search Mixamo for                                   | Used for                          |
| ------------------- | --------------------------------------------------- | --------------------------------- |
| `anims/sprint.fbx`  | "Fast Run" or "Sprint" (In Place)                   | the opening sprint                |
| `anims/run.fbx`     | "Running" (In Place)                                | runs between obstacles            |
| `anims/jump.fbx`    | "Running Jump" (In Place)                           | box jump, pontoon hop             |
| `anims/hang.fbx`    | "Hanging Idle"                                      | rope swing                        |
| `anims/climb.fbx`   | "Climbing" (wall climb, In Place)                   | climbing wall                     |
| `anims/mantle.fbx`  | "Climbing To Top" / "Braced Hang To Crouch"         | over the top of the wall          |
| `anims/slide.fbx`   | "Running Slide" or "Sitting"                        | the slide                         |
| `anims/land.fbx`    | "Falling To Landing" / "Hard Landing"               | landing on the pontoon            |
| `anims/fall.fbx`    | "Falling Idle"                                      | release from the rope (optional)  |
| `anims/set.fbx`     | "Sprinter Start" / "Start Running" (optional)       | starting blocks                   |
| `anims/idle.fbx`    | "Breathing Idle"                                    | fallback                          |
| `anims/victory.fbx` | "Victory" / "Cheering"                              | finish line                       |

Only `sprint`, `jump`, `hang`, `climb` and `slide` are essential; the rest fall back to a near match.
How each clip is timed: run/sprint/climb cycles are locked to distance travelled (scrubbing backwards
plays them backwards), one-shots (jump, land, mantle, victory) are locked to the obstacle's progress.
