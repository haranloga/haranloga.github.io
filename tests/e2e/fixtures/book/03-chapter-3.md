---
summary: Chapter 3 of the test book
---
# Transport protocols

## Overview of chapter 3

This is the opening section of chapter 3. It holds enough text that a reader can select a sentence, draw next to it and fold the section away. The sentence about the rate limiter is here so search can find it in chapter 3.

A second paragraph keeps the section long enough to scroll. Networks move data in small pieces, and each layer adds its own header before the piece goes out on the wire.

```bash
# Show the routing table
ip route show
```

## Details of chapter 3

More detail for chapter 3, with a list:

- First point about layer 3
- Second point about layer 3
- Third point about layer 3

## Revise

<details>
<summary>In chapter 3, what breaks if the header checksum is skipped on a noisy link?</summary>

Corrupted packets are passed up as good data, so the error surfaces far from its cause. The checksum lets the receiver drop them at once.
</details>

## Throughput

The time to send a file is $t = \frac{s}{b}$ for size $s$ and bandwidth $b$, and it costs \$0 on a LAN.

$$
T_{\text{total}} = \sum_{i=1}^{n} \frac{s_i}{b}
$$
