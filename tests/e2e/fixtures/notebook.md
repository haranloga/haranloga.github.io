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
