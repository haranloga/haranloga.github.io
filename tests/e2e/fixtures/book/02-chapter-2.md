---
summary: Chapter 2 of the test book
---
# Routing basics

## Overview of chapter 2

This is the opening section of chapter 2. It holds enough text that a reader can select a sentence, draw next to it and fold the section away. The sentence about the rate limiter is here so search can find it in chapter 2.

A second paragraph keeps the section long enough to scroll. Networks move data in small pieces, and each layer adds its own header before the piece goes out on the wire.

```bash
# Show the routing table
ip route show
```

## Details of chapter 2

More detail for chapter 2, with a list:

- First point about layer 2
- Second point about layer 2
- Third point about layer 2

The diagram shows a packet's path from the sender to the receiver, one hop at a time.

```diagram
style icons
title A packet's path through two routers
node host 1,1 "Sender" icon=user
node sw 2,1 "Switch" icon=network
node r1 3,1 "Router one" icon=gateway
node r2 4,1 "Router two" icon=gateway
node dst 5,1 "Receiver" icon=server
edge host -> sw "frame"
edge sw -> r1 "frame"
edge r1 -> r2 "packet"
edge r2 -> dst "packet"
```

## Revise

<details>
<summary>In chapter 2, what breaks if the header checksum is skipped on a noisy link?</summary>

Corrupted packets are passed up as good data, so the error surfaces far from its cause. The checksum lets the receiver drop them at once.
</details>
