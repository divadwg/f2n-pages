Drop saved listings here, then run:  node athens-deal-scanner-data/ingest.mjs inbox

One listing per file, as .txt or .html. Put the file in the folder named after where it came from:
  eauction/      auction notices from eauction.gr (save the page, or copy the notice text)
  classifieds/   ads from xe.gr and similar sites
  facebook/      posts from Facebook groups and Marketplace
Several listings can share one file if a line of dashes (---) separates them.

Files whose name starts with "example" are the invented ones that ship with the project.
They are marked Sample on the page.

Everything else in this folder is ignored by git, so the raw pages you save, which can hold
names and phone numbers, stay on your machine. The script strips phone numbers, email
addresses and the names on auction notices before it writes the feed file.
