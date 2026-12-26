# PAMALI — Desa Tanpa Nama

[Panduan Bahasa Indonesia](PANDUAN.md) · [Play offline](dist/Pamali.html) · [Deploy on the VPS](DEPLOY.md)

The game starts in **Bahasa Indonesia**. Select **English** at the bottom of the title screen, or use **Pengaturan → Bahasa → English → Terapkan**. Each player can use a different language. In-world Indonesian road signs and handwritten inscriptions remain part of the setting.

Take the wheel of a right-hand-drive minivan on a wet mountain pass. A crash leaves everyone on foot. Find the parts to repair the van, survive Desa Sukamaju and drive out together.

The game contains sudden sounds, frightening close-ups and lightning. To reduce flashes and camera movement, enable **Settings → Reduce flashes and camera shake**. Headphones help with direction and distance.

## Play solo

Open [dist/Pamali.html](dist/Pamali.html) in a recent desktop browser with hardware acceleration. This self-contained edition runs offline. To inspect both spirits, open **Credits → View spirits**, select a model, drag to rotate it and select **Close up**.

To run from source, use Node.js 22 or newer in the project folder.

```sh
npm ci
npm start
```

Open [localhost:5173](http://localhost:5173/). On Windows, use `npm.cmd` if your PowerShell configuration blocks npm's script shim. Press Ctrl+C in the server terminal to stop it.

Quick starts for the default server port are [Low](http://localhost:5173/?quality=0), [Medium](http://localhost:5173/?quality=1), [High](http://localhost:5173/?quality=2) and [Ultra](http://localhost:5173/?quality=3). The URL selects the initial preset for that visit. Use the plain URL to load saved preferences.

Select **New Game**, choose a difficulty and select **Begin drive**. **Start at village** is available before departure for a shorter session. The 410-metre approach starts at a standstill. Use quick steering taps and aim for about 30–40 km/h near the signs. The road forks three times. The final drive also uses steering and pedals.

Solo play saves locally while walking after a crash and in the village while you are alive, up to the final surge. **Continue** restores the latest checkpoint for this browser and origin. A browser may restrict local storage for file URLs or private windows. Use the local server for more consistent saves. Starting a new journey or winning clears the previous checkpoint. Pausing solo play and reloading a save preserve time already spent in the village.

### Difficulty and the first three minutes

Set your preference in **Settings → Difficulty** or choose before departure. In a group the host chooses for everyone. A village retry keeps the chosen difficulty and the original route.

| Mode | What changes |
| --- | --- |
| Follow the route | Each wrong turn while driving increases the threat in the village. Three wrong turns lead to Nightmare. |
| Easy | Lower top speed, extra stamina, two extra pieces of chalk, fewer illusions and a slower hunter. |
| Normal | Four parts. Wrong turns do not raise the threat. |
| Hard | Stronger pursuit, greater detection range and more frequent illusions. |
| Nightmare | Fastest pursuit, a fifth part and unsealed doors that can open by themselves. |

All modes give the group one extra piece of chalk for driving all three safe branches. An empty tank and a puncture at the gate start the repair story on an intact run. An earlier impact disables the vehicle and the whole group walks to the gate. Both paths at each fork eventually meet. The abandoned van reappears ahead of the walkers as part of the story. After repairs, the group must drive out. A crash or wrong turn during the escape ends that attempt.

The first **180 seconds of village simulation** are free of Pocong in every mode. Driving, the crash, walking to the gate and solo pauses use none of this time. In co-op the clock starts when everyone reaches the gate. Kuntilanak remains active indoors. Check the countdown beneath the current objective.

## Host on the VPS

[DEPLOY.md](DEPLOY.md) covers the GitHub checkout, Docker Compose, the existing Nginx service, HTTPS, four-player checks and rollback at `horror.alfino.dev`. The container builds directly from source. The public Compose configuration uses STUN for voice address discovery. The local editions below work without that service.

## Play with two to four people

The portable edition needs just [Host.mjs](dist/Host.mjs) and [Pamali.html](dist/Pamali.html) in the same folder. Only the host computer needs Node.js 22 or newer. From the project folder, run the following command. It works without installing npm packages or connecting to the internet.

```sh
node dist/Host.mjs --lan
```

1. On a trusted local network, open one of the printed LAN addresses on each device. Use the actual port printed by the server. For local testing on one computer, omit `--lan` and open the localhost address in separate tabs. For a development server that serves the source modules, use `npm run lan` after `npm ci`.
2. Choose **Co-op** and enter a name. One person creates a room and shares its five-character code. The others join with that code before the drive begins.
3. Choose a microphone mode in the lobby or group menu. The host selects the difficulty and chooses **Begin drive** or **Start at village** before play begins.
4. Keep the server running. If the driver leaves, another player becomes the driver. Group menus leave the world running. A room lasts until the last client disconnects. There is no mid-game join or persistent room save.

### Proximity audio and voice

Voice starts **Off**. Opt in to **Push to talk** or **Open mic** and accept the browser's microphone request. Hold **V** or the on-screen mic for push-to-talk. **B** stops capture or restores your last active mode. Mute individual people in the group menu. The master mute controls playback. Use the microphone controls to stop transmitting.

The Node server runs the shared simulation, passes room messages and negotiates peer connections. Audio travels directly between browsers using WebRTC. There is no recorder or public relay. In the van, sound comes from occupied seats. On foot, on the mountain and in the village, voices fall off to silence at 16 metres. Walls, doors, and hiding spots muffle sound. Each listener's device mixes the audio. Every peer receives the audio stream, so distance does not provide privacy. The game does not analyze speech. Use **X** to perform the in-game callout.

Browsers allow microphone access on localhost or a trusted HTTPS origin. Plain HTTP over a LAN supports co-op without a mic and can fall back to WebGL 2. For voice across devices, use an existing certificate and key that match the hostname or IP you open and are trusted on the participating devices. For example, in PowerShell, set the two paths before starting the server.

```powershell
$env:TLS_CERT = 'D:\certs\village.pem'
$env:TLS_KEY = 'D:\certs\village-key.pem'
node dist/Host.mjs --lan
```

Open the matching HTTPS URL and port. Keep private keys outside the project. The host tries ports 5173 through 5182 until it finds one available. Use `PORT` to choose an exact port and `HOST` to bind a specific address. The default server listens on loopback. The LAN option binds all local interfaces. This setup is intended for a local network with direct peer connectivity. Client isolation, VPNs and firewalls can prevent peer audio even when the room itself works.

## Controls

| Situation | Keys | Action |
| --- | --- | --- |
| On foot | W A S D, mouse | Move and look. Click the scene to capture the pointer, or drag or use the arrows. |
| On foot | Shift, C | Sprint or crouch. Sprinting makes noise. |
| On foot | E | Interact, collect, latch or hide. Hold for timed tasks and reviving a teammate. |
| On foot | F, Q | Toggle the flashlight or knock to test a door. |
| On foot | R | Hold for three seconds inside a latched house at a closed exit to redraw a seal with chalk. |
| On foot | X | Call out to break a nearby illusion. Pocong can hear it. |
| Driver | W or ↑ | Accelerate. Release to coast. The transmission shifts automatically. |
| Driver | S or ↓ | Brake. Hold after stopping to reverse. W brakes when reversing. |
| Driver | A, D or ←, → | Steer continuously. Wet asphalt, gravel, speed and slope affect control. |
| Driver | H, Space | Toggle headlights or apply the handbrake. |
| In the van | C, mouse drag | Toggle the cabin and follow cameras. Drag to look around and release to recenter. |
| Passenger | A, D, F | Aim a hand lamp at either road sign or turn it off. |
| In the van | M, R, G | Hold to inspect the mirror, cycle radio stations or roll your window up or down. |
| Anywhere | Tab or J, Esc | Open the map and notes, or pause and go back. |
| Co-op | V, B | Hold to speak or toggle your mic. |

A standard gamepad also works inside the van. Using Xbox-style labels, the left stick steers and the right stick looks around. RT gives proportional throttle, LT brakes and then reverses, and A holds the handbrake. Use Y to change cameras, LB to check the mirror, X for the lights, RB for the radio and B for the window. Passengers can aim with the left and right D-pad buttons. Use the keyboard and mouse or touch for menus and walking. The browser may require a button press to detect the controller.

On touchscreens, slide the left pad horizontally to steer while pressing a pedal on the right. The small round button applies the handbrake. Tap the camera button to switch views. On foot, drag the left pad to move, push to the edge to sprint and swipe the view to look. Tap or hold the action icons.

### Surviving the village

- **Pocong** hunts outside. Close both exterior doors and latch both windows. While the house stays shut his scare is a smile through the glass. A broken seal can be restored with chalk. Watch unmarked doors on Kliwon nights.
- **Kuntilanak** can change what one person sees, even when the rest of the group sees an ordinary exit. Test a suspicious door, keep a light trained on it or get a teammate's help. The indoor scares come from her.
- Check the field journal for the village map, current inventory and clues. The Warung, Pos Ronda, Pak RT's house and Bengkel each have a different puzzle. At the van, start by the right front wheel, refuel toward the rear, then get to the driver's door.

## Graphics

The renderer prefers WebGPU and supports a WebGL 2 fallback. A desktop with a dedicated GPU is recommended for Ultra. Select **Settings → Graphics** and apply the new preset. Changes to the preset rebuild the procedural scene. A group session continues during this step.

| Preset | Rendering |
| --- | --- |
| Low | Lower internal resolution, lighter vegetation, no live shadow maps or planar reflections |
| Medium | Moon shadows, bloom and three depth-limited mist samples |
| High | Flashlight and indoor shadows, wet paint and glass reflections, volumetric headlights, puddle reflections, ambient occlusion, six mist samples |
| Ultra | Supersampling subject to a pixel cap, 4× MSAA, 4096-pixel moon shadows, 2048-pixel flashlight shadows, denser foliage, ten mist samples |

The driving simulation runs a bicycle model in steps of up to 1/120 second. It accounts for grade, grip, gear changes, braking, body roll and pitch. Collision tests cover the front, rear and sides, including when reversing. The model is tuned for gameplay.

The speedometer and tachometer read the simulation. The wheel, hand position, pedals, brake lights, selector and engine sound respond to the drive. Wipers clear droplets on the windshield, and a frontal crash can fracture the glass. A second camera shows the road behind and the rear seats. Side mirrors update in turns when visible. High and Ultra capture a local environment map for the van at the parking spot or on the forest road. This is a static reflection of the surroundings. The mirrors are live.

All presets use distance-based level of detail. Distant surfaces reuse the same UVs, positions, normals and materials with coarser triangle indices. Changes have separate approach and retreat distances. An enclosed view skips exterior rendering when no window or opening is in sight. Close encounters, the smiling window face and the model viewer keep the selected preset's full rig.

WebGPU limits the render queue to two or three unfinished frames, using measured completion times. Input, game logic and sound continue when the GPU is busy. The frame counter measures actual 3D draws. Start with **Medium** for smooth motion. For sharper shadows and wet-road reflections, try **High** with **Dynamic resolution → Aim for 60 FPS**. Ultra is intended for powerful GPUs.

**Dynamic resolution** is optional and defaults to off. Choose a 30, 45 or 60 FPS target. It scales the 3D buffer between 60% and 100% of the preset width and height, leaving menus and text sharp. Frame rates depend on hardware and scene complexity. For a slower machine, start with Medium or Low and turn on **Show frame rate**. For a forced compatibility launch, open [Low with WebGL 2](http://localhost:5173/?quality=0&webgl).

The scene uses simplified mesh indices for distant geometry, preserving changing poses, lighting and close-up detail. No octahedral impostor atlases are required.

### Measured driving performance

One complete drive per preset in Chromium at 1280 × 800, on an integrated AMD Radeon GPU using WebGPU. Dynamic resolution was off. The test switched views at 130, 260 and 365 metres. Both views include turns. The numbers exclude loading and the stationary start.

| Preset | Cabin FPS | Follow FPS | Median cabin (ms) | Median follow (ms) | P95 cabin (ms) | P95 follow (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 85.8 | 98.6 | 7.0 | 7.0 | 20.9 | 10.2 |
| Medium | 59.0 | 52.7 | 11.8 | 12.3 | 28.0 | 34.8 |
| High | 36.4 | 37.3 | 20.8 | 20.8 | 41.6 | 34.9 |
| Ultra | 13.4 | 18.1 | 62.2 | 41.3 | 125.0 | 254.4 |

FPS is the average for the view. Lower frame times are better. P95 means that 95% of frame intervals were at or below the listed time. This machine occasionally took over 100 ms for a frame even on Low. These are measurements from one run per preset. Expect different results on other hardware.

## Build and verify

```sh
npm run build
npm test
npx playwright install chromium
npm run test:all
```

The build produces a self-contained `dist/Pamali.html`, the optional portable server `dist/Host.mjs` and the split files for static hosting. Co-op requires the included server. All art, meshes, textures, weather, lettering and non-musical sound effects are generated in code. The story uses captions and readable notes. The reference photos and design draft are excluded from the game. The bundles include the Three.js and ws MIT licenses.

The Node tests cover steering, gamepad triggers, the driver’s arms, braking, eight routes, collision exits for every seat, group arrival, both endings, difficulty, localization, the 180-second grace period, co-op rooms, acoustics and rendering logic. The browser suite drives solo play, graphics changes, touch layouts, a simulated browser gamepad, four simultaneous clients with simulated microphones, offline startup and a two-person co-op run from an isolated copy of the portable edition. `npm run test:voice` runs the smaller two-client voice test. Set `CHROME_PATH` to a compatible installed Chromium executable to use it instead of a Playwright download.

Run `npm run benchmark` to measure fixed scenes at 1280 × 800. Set `QUALITY` to a comma-separated list of preset indices from 0 to 3, `TARGET` to test dynamic resolution, or `SHOTS=1` for matching screenshots. Results in `.cache/` include average, median and 95th-percentile frame time, submitted triangles and draw calls across passes. Test on an idle machine and compare the same browser, display and power mode.

Run `npm run benchmark:drive` for a full moving trip using only steering, pedals and camera controls from the test driver. The log includes average FPS and median, 95th- and 99th-percentile frame intervals in milliseconds for both views. The JSON file in `.cache/` also records slower frames by road position. For multiple presets in PowerShell, use `$env:QUALITY='0,1,2,3'` before launching. Set `$env:GL='1'` to run the WebGL 2 path. The test driver is excluded from the game.

- `game/shared/` contains the world layout, interactions, deterministic simulation, road model, collision handling and navigation.
- `game/art/` contains geometry, materials, animation, LOD, effects and rendering.
- `game/interface/` contains the menu, journal, puzzles, HUD and model viewer.
- `game/sound.js` and `game/network.js` handle spatial audio and peer connections.
- `server.mjs` hosts the browser modules, rooms and shared game state.
