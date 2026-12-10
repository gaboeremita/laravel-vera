# Avatar and World runtime

An assistant has either a portrait, which shows emotions, or a 3D avatar, which plays poses. Only assistants and NPCs with a 3D avatar can live in a world. [ARCHITECTURE.md](../../ARCHITECTURE.md#worlds) explains worlds in text.

## Files and where they are used

```mermaid
flowchart TB
    assistant["Assistant - portrait_type and kind"]
    assistant -->|"image"| emotion["Emotions - regular or restricted"]
    emotion --> emotionImage["Polymorphic image"]
    emotion --> emotionVideo["Polymorphic video"]

    assistant -->|"avatar3d"| vrm["Polymorphic VRM file"]
    assistant --> pose["Poses - normalized blendshapes"]
    pose --> animation["Optional VRMA or FBX animation"]
    vrm --> portraitRuntime["VrmAvatar portrait runtime"]
    pose --> portraitRuntime

    assistant --> resident["WorldResident placement"]
    world["World"] --> region["Region"]
    world --> card["Card and portrait images"]
    region --> card
    region --> resident
    region --> glb["Environment GLB"]
    region --> track["Optional MP3 or WAV track"]
    glb --> worldRuntime["React Three Fiber WorldScene"]
    resident --> worldRuntime
    vrm --> worldRuntime
    pose --> worldRuntime
    track --> music["WorldTrackPlayer"]

    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    classDef store fill:#dcfce7,stroke:#16a34a,color:#052e16
    class assistant,emotion,pose,resident,world,region,portraitRuntime,worldRuntime,music core
    class emotionImage,emotionVideo,vrm,animation,glb,card,track store
```

## Entering a world

```mermaid
stateDiagram-v2
    [*] --> SessionList
    SessionList --> SessionCreated: Create session, needs a spawn point
    SessionList --> Loading: Select existing session
    SessionCreated --> Loading: Navigate with session ID
    Loading --> Error: World, environment, or session unavailable
    Loading --> Entering: World and session loaded
    Entering --> Error: GLB load or collision build fails
    Entering --> Ready: Walkable spawn resolved
    Ready --> Exploring: Pointer lock and movement enabled
    Exploring --> Chatting: C within 4 m of a resident
    Chatting --> Exploring: Close chat, or more than 12 m apart
    Exploring --> Loading: Passage to another region
    Exploring --> Saving: Every 10 seconds or exit
    Chatting --> Saving: Component unmount or exit
    Saving --> Exploring: Position saved
    Saving --> SessionList: Exit
    Saving --> SessionList: Session no longer exists
    Error --> SessionList: Return
```

```mermaid
sequenceDiagram
    actor User
    participant Page as WorldPage
    participant API as Laravel world APIs
    participant Scene as WorldScene
    participant Env as WorldEnvironment
    participant Collision as WorldCollision
    participant Resident as ResidentController
    participant Chat as WorldChat

    User->>Page: Open world with a session
    Page->>API: GET world
    Page->>API: GET sessions
    API-->>Page: Region, residents, saved position
    Page->>Scene: Mount with environment URL and initial position
    Scene->>Env: Load GLB
    Env->>Collision: Build collision geometry and a free starting position
    Collision-->>Scene: Collision world and valid spawn
    Scene->>Collision: Restore saved position or use spawn
    loop Residents, stationary ones within 30 m
        Scene->>Resident: Lazy-load VRM and update behavior
    end
    Scene-->>Page: Ready
    User->>Scene: WASD and pointer movement
    Scene->>Collision: Stepped collision-aware move
    Scene-->>Page: Changed position
    User->>Chat: Interact with nearby resident
    Chat->>API: Find or create conversation scoped to world session
    Chat->>API: Send message with world ID
    API-->>Chat: Reply with optional pose
    Chat->>Resident: Trigger pose animation and blendshapes
    Page->>API: Persist position every 10 seconds and on unmount
```

## What a resident is doing

```mermaid
stateDiagram-v2
    [*] --> Unloaded
    Unloaded --> Deferred: Stationary and farther than 30 m
    Unloaded --> LoadingVRM: Moving behavior, or within 30 m
    Deferred --> LoadingVRM: Within 30 m
    LoadingVRM --> Idle: VRM loaded, posture default pose held
    Idle --> Roaming: Behavior is roam
    Roaming --> Idle: World paused
    Idle --> Routing: go_to, follow, use, wander, plan step
    Routing --> Idle: Arrived, failed after re-plans, or interrupted
    Routing --> OnSpot: Arrived at a spot with a resting posture
    OnSpot --> Routing: Next move stands them up
    Idle --> Swimming: Water deeper than 1.1 m
    Swimming --> AtEdge: Stopped beside the pool wall
    AtEdge --> Swimming: Moves again
    Swimming --> Idle: Water shallower than 0.9 m
    Idle --> PoseActive: Chat, activity or plan step triggers a pose
    OnSpot --> PoseActive: Pose in their posture
    PoseActive --> Idle: Pose finishes and eases back
    Idle --> Disposed: Component unmount
```

**Movement.** Residents follow routes on a navigation grid, through the same collision geometry as the player. A resident who gets stuck steps back and takes another route.

**Postures.** Each posture has its own default pose. On a seat or bed, the resident's hips are fitted to the marked surface. In water deeper than 1.1 m they swim, and they rest at the edge when they stop beside it.

**Autonomous residents** choose their next step while the user is present. A thought bubble shows the reason and the action.

## Player interaction

The player is a first-person view with no body. `FirstPersonController` keeps their position at the feet, with the way they move, their posture and the spot they hold. Everything else in the world reads that state, and the session saves that position.

```mermaid
stateDiagram-v2
    [*] --> Walking
    Walking --> Running: Shift while moving
    Running --> Walking: Shift released
    Walking --> Crouching: Q
    Crouching --> Walking: Q
    Crouching --> Running: Shift
    Walking --> Swimming: Water deeper than 1.1 m
    Swimming --> Walking: Water shallower than 0.9 m
    Walking --> OnSpot: Card activity with a resting posture
    OnSpot --> Walking: WASD, Space or Shift
    Walking --> InActivity: Card activity without a posture
    InActivity --> Walking: Ring fills, or WASD cancels
```

- **Location.** `LocationTracker` finds the player's floor and innermost zone every 150 ms. The page shows a title when they enter another zone, and the name above the map.
- **Swimming.** The player walks on the bottom of the pool, so walls and steps still stop them, and the view floats above the surface.
- **Objects.** `SpotBeacons` draws a dot at the objects within 6 m, and highlights the one in reach, within 2.5 m. `E` opens what the object offers and `G` what the zone offers.
- **Activities.** Resting ones move the view to the spot. The others fill a ring for 3 seconds. The player and the residents can't take the same spot.
- **What residents notice.** Each message and each decision of a resident includes where the player is and what they are doing. When the player does something, the residents who can see them record it through the `observations` route: those on the same floor, within 15 m and with nothing in between, who are within 4 m or facing the player.
- **Facing.** A resident turns toward the player when a conversation opens and when they play a pose in it, unless they hold a seat or a bed.

## Playing a pose

```mermaid
flowchart LR
    reply["LLM reply with a pose tag"] --> parse["Pose name checked"] --> trigger["Unique trigger ID"]
    trigger --> blendIn["Capture current bones and blend into clip"]
    blendIn --> play["Play VRMA or retargeted FBX once"]
    play --> hold["Hold static final frame when needed"]
    hold --> blendOut["Blend to rest or resume default loop"]
    blendOut --> idle["Idle blink, expressions, and head sway"]
    trigger --> facial["Apply pose blendshapes"] --> decay["Hold with animation or 3.5 second timer"] --> idle

    classDef core fill:#ede9fe,stroke:#7c3aed,color:#2e1065
    class reply,parse,trigger,blendIn,play,hold,blendOut,idle,facial,decay core
```

## Music

A region's music starts when the region is ready. At the end it fades out, waits 3 seconds and starts again. The browser remembers the volume.

---

[Previous](05-provider-resolution.md) · [Index](README.md) · [Next: Deployment and operations](07-deployment-and-operations.md)
