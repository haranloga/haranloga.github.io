---
title: Book or course name
shelf: Offensive Security
tags: tag-one, tag-two
status: in-progress
summary: One or two sentences on what it covers, shown on the library card and the book page.
source: https://www.notion.so/notion-page-link
date: YYYY-MM-DD
---
<!--
Book template. Copy this folder to private/<book>/ (git-ignored):

  private/<book>/book.md            this file: front matter + a short overview
  private/<book>/01-first-topic.md  one file per chapter, in name order
  private/<book>/02-second-topic.md
  private/<book>/images/...         images, linked relative to the chapter

Lock the whole book (every review shares the courses password):

  node scripts/protect.cjs private/<book> --slug <book> --title "Course review" --password-file private/courses.password.txt

The book home (/locked/<book>/) gets a progress ring, "Continue reading",
a book map with every chapter and its sections, and the chapter list. Each
chapter is its own page (/locked/<book>/<chapter>/) with the chapter list,
"On this page", Mark chapter done, and previous/next.
-->
# Book or course name

A short overview: what the book covers and how it is organised.
