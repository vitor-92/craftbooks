# Start here

**ColorForge** is a local platform for producing coloring books and selling them as **paperbacks on Amazon (amazon.com)** through **KDP (Kindle Direct Publishing)**. More categories will follow: activity books, journals, planners.

## How the pieces fit together

```
You (ColorForge dashboard, in the browser)
   │
   ▼
Local server (Node)  ──►  KDP PDFs (interior + cover)
   │
   ├─► Claude Code ("claude" CLI, your Claude login)
   │      plans the pages, analyzes references, writes the listing
   │
   └─► Codex (OpenAI app, your ChatGPT login)
          draws every page and the cover (image_gen tool / GPT Image)
```

- **Codex** draws every page and the cover using your **ChatGPT subscription**: no API key and no extra credits. Your reference images are attached as a style guide.
- **Claude** (local) plans the scenes, extracts the style from your reference images and writes the Amazon listing.
- **EveryGen AI** is an optional **alternative** generator with several models and credit-based pricing. You can turn it on in Settings.
- **The app** downloads the images and cleans up the line art (pure black and white, 300 DPI). It also builds the **interior PDF** and the **cover PDF** (with a calculated spine) following KDP's rules.

## A book's workflow (summary)

| # | Step | Where | Result |
|---|-------|------|-----------|
| 1 | Theme, audience, trim size, style | **Book** tab | book settings |
| 2 | Reference images | **References** tab | style notes used in every prompt |
| 3 | Plan and generate the pages | **Pages** tab | 30–50 approved drawings |
| 4 | Cover art | **Cover** tab | full-color front cover + back cover |
| 5 | Title, description, keywords, price | **Listing** tab | text ready to paste into KDP |
| 6 | PDFs + checklist | **Export** tab | `interior.pdf` + `cover.pdf` |
| 7 | Publish | KDP website | book on sale within 72 hours |

## Reading order

1. [Installation and connections](01-install-and-connections.md): run the app and check Codex/Claude. Do this **once**.
2. [Creating a book in the platform](02-creating-a-book.md)
3. [KDP account, taxes and payments](03-kdp-account-and-taxes.md): do this **once**, before your first book.
4. [KDP technical specifications](04-kdp-specifications.md)
5. [Publishing on KDP, screen by screen](05-publishing-on-kdp.md)
6. [Listing and SEO](06-listing-and-seo.md)
7. [Pricing and royalties](07-pricing-and-royalties.md)
8. [Rules, copyright and AI](08-rules-rights-and-ai.md): **read this before publishing**.
9. [Post-launch and marketing](09-post-launch-and-marketing.md)
10. [Final checklist](10-checklist.md)

> All **book** content (pages, cover, listing) is produced in **English**, because the books are sold on amazon.com. The dashboard and this guide are available in English and Portuguese.
