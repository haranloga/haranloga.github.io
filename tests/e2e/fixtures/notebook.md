---
title: Test notebook on caching
shelf: Testing
tags: caching, redis
status: in-progress
summary: A small notebook used only by the automatic browser tests.
date: 2026-12-01
---
# Test notebook on caching

```markmap
# Caching
## [Why cache](#why-cache)
- Fewer reads on the database
## [Eviction](#eviction)
- LRU and LFU
```

## Why cache

A cache keeps hot data close to the reader, so most reads never reach the database. The rate limiter example below shows a counter kept in Redis.

Each request checks the counter first, then the database only on a miss. This paragraph exists so the pen test has a long block to write next to, and so the highlights test has a sentence to select.

```bash
# Count the keys in the cache
redis-cli DBSIZE
```

## Eviction

When memory is full, the cache drops keys. LRU drops the least recently used key; LFU drops the least frequently used one.

```python
from functools import lru_cache

@lru_cache(maxsize=128)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
```

- [ ] Compare LRU and LFU on a skewed workload

## Revise

<details>
<summary>A cache of 100 keys sees 101 distinct keys in a loop. What hit rate does LRU get, and why?</summary>

Zero. Each new key evicts exactly the one that comes back next, so every read misses. LFU or a random policy does better here.
</details>

<details>
<summary>Why can a write-through cache still serve a stale value under two concurrent writers?</summary>

The two writes can reach the database and the cache in opposite orders, so the cache keeps the older value. Versioned writes or deleting the key instead of setting it avoid it.
</details>

## Hit rate playground

Drag the hit rate and see the average read time:

```playground
{
  "title": "Average read time",
  "hint": "Average time $t = h\\,f + (1 - h)\\,m$ for hit rate $h$.",
  "controls": [
    {"id": "tier", "type": "choice", "label": "Cache", "options": ["memory", "disk"]},
    {"id": "h", "type": "slider", "label": "Hit rate", "min": 0, "max": 1, "step": 0.01, "value": 0.9, "pct": true},
    {"id": "s", "type": "steps", "label": "Step", "options": ["Hits", "Misses", "Average"]},
    {"id": "u", "type": "choice", "label": "Disk kind", "options": ["SSD", "HDD"], "show": "tier == 1"}
  ],
  "let": {
    "fast": "pick(tier, 1, 10)",
    "t": "h * fast + (1 - h) * 50",
    "w": "softmax([2, 1, 0])",
    "M": "causal(3)"
  },
  "views": [
    {"type": "bars", "title": "Share of reads", "value": "[h, 1 - h]", "labels": ["hit", "miss"], "pct": true, "max": 1},
    {"type": "plot", "title": "Map", "x": "hits", "y": "misses", "points": [{"at": "[h, 1 - h]", "label": "\u0027now\u0027", "guides": true}]},
    {"type": "matrix", "title": "Mask", "value": "mask([[1,2,3],[4,5,6],[7,8,9]], M)", "mask": "M", "masked": "blocked"},
    {"type": "table", "head": ["Step", "Value"], "rows": [["\u0027weights\u0027", "pct(w)"]], "highlight": "s", "tones": "[[\u0027on\u0027]]"},
    {"type": "flow", "items": [{"label": "Request", "value": "\u0027read\u0027"}, {"label": "Cache", "value": "pick(tier, \u0027memory\u0027, \u0027disk\u0027)"}, {"label": "Result", "value": "h > 0.5 ? \u0027mostly hits\u0027 : \u0027mostly misses\u0027"}]},
    {"type": "text", "wide": true, "text": ["Average read: **{round(t, 1)} ms** at {pct(h, 0)} hits."]}
  ]
}
```
