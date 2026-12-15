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

## Revise

<details>
<summary>In chapter 2, what breaks if the header checksum is skipped on a noisy link?</summary>

Corrupted packets are passed up as good data, so the error surfaces far from its cause. The checksum lets the receiver drop them at once.
</details>
