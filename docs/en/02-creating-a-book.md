# Creating a book in the platform

## 1. New book

Click **+ New** in the book list and fill in:

- **Theme:** be specific. "cute baby dinosaurs doing everyday activities" sells better than "dinosaurs".
- **Audience:** sets the line weight and the level of detail.
  - Toddlers (2–5): *Bold & Easy*, big shapes.
  - Kids (4–8): cartoon.
  - Adults: detailed, mandala, *cozy*.
- **Trim size:** **8.5" × 11"** is the market standard. Square (8.5 × 8.5) works well for kids' books.
- **Number of drawings:** 30–50 is typical. More pages raise the printing cost (see [Pricing](07-pricing-and-royalties.md)).

## 2. Book tab

- **Title, subtitle, author/brand:** these appear on the title page, the copyright page and the cover. The author can be a publishing brand (e.g. "Sunny Crayon Press").
- **Keep the age out of the title.** The title stays short and clean (e.g. "Little Dino Snow Day Coloring Book"). The age range goes in the **subtitle** ("...for Kids Ages 4-8"), which helps Amazon search, and in the **"AGES 4-8" badge** in the corner of the cover. The **Age range** field (Book tab) follows the audience; leave it empty for no badge.
- The **suggest** button in "New book" proposes a theme, title and subtitle for you.
- **Line style:** the base preset for every prompt.
- **Extra pages:** title page, copyright (with an AI-use notice), "This book belongs to", "Test your colors" and "Thank you" (asks for a review).
- **KDP format:**
  - **No Bleed** is the norm for coloring books, because the drawing sits inside the margin.
  - A **safety margin** of 0.5" protects against the printer's trim variance.
  - **Pure black & white** removes the grays the AI sometimes adds.
- The **Book numbers** card shows the PDF page count, spine width, printing cost, minimum price and royalty.

## 3. References tab

1. Drag in images with the **style** you want: pages you admire, your own sketches, a character **of your own**. Or pick **1 to 5 images** and click **Generate with Codex**: it creates references from the theme, style and audience (character sheet, full scene, simple page, background, detailed page). Each one takes ~45 s.
   - Generated references carry the **AI · Codex** badge. Delete the ones you don't like (trash can → **Delete** to confirm).
2. Click **Analyze style with Claude**. It looks at the images and writes **style notes** in English, which go into every prompt.
3. Edit the notes freely and accept the suggested preset if it makes sense.

> References guide the **style**; they must not be copied. Never use third-party characters (Disney, Pokémon, Bluey, etc.). See [Rules](08-rules-rights-and-ai.md).

The **first 3** references are also **attached** to every Codex generation as a style guide ("attached" chip). The rest are only used for Claude's analysis. Put your best ones first.

## 4. Pages tab

1. **Add pages:** choose "fill up to 30 / 40 / **50** / 60 drawings". Each option shows the page count, the printing cost and the profit per sale. **50 drawings = 108 pages** is the sweet spot: minimum printing cost and a $9.99 price at the 60% royalty rate.
   - Claude creates new scenes in the same world without repeating the ones you already have. You can add a direction (e.g. "more different little animals").
   - With **"Generate the images right away"** checked, Codex draws everything immediately (~45 s per image, 3 at a time). Unchecked, it only creates the prompts for you to review.
2. Review the prompts: click the text to edit it and see the **final prompt** sent to the image generator.
3. **Generate 1–2 pages first** (the *generate* button on the card) and check the style. Adjust the notes and the preset if needed.
4. **Generate pending:** sends everything to the queue. Codex generates 3 pages in parallel, about 40–50 s each; a 50-page book takes around 15 minutes. Follow along in the task panel in the corner or in the **Queue**.
5. Review each page (click to enlarge):
   - **A** approves the page; the ← → arrows move between pages.
   - **Redo** generates a new version. Earlier versions are kept in the version dots.
   - **⬆ (upload)** replaces the image with a file of your own.
   - **↑ ↓** reorder pages. The order in the tab is the order in the book.
6. Only **ready** or **approved** pages go into the PDF. Approve everything to finish this step.

**What to reject:** text/letters in the image, gray or shading, lines that are too open, deformed hands/paws, repeated scenes, anything that looks like a well-known character.

## 5. Cover tab

- **Fill in cover (AI):** Claude looks at up to 6 finished drawings, the current art (if any) and the book info, then fills in the cover prompt, the back cover text and the colors (background, text and badge). The app guarantees readable contrast. Check **Generate the cover art right after** to send it straight to Codex.
- When generating the cover, Codex receives 3 interior drawings as character references, so the full-color cover shows the same little animals as the book.
- The **cover prompt** is also written by Claude during planning; edit it freely.
- **"AI writes the title in the art"**:
  - Checked: the model draws the lettering, which looks nicer. Check the spelling!
  - Unchecked: the app overlays the title on a banner.
- **Safe area:** all AI-generated art is fitted **inside KDP's safe area**, 0.125" in from the trim line, with some extra room. The strip out to the bleed is filled with a blurred extension of the art itself, so nothing important gets cut off. Older covers show the warning "This art runs edge to edge" with a **Fit to safe area** button. Art you upload yourself (*Upload art* button) is not changed: leave the margin yourself.
- **Age badge:** an "AGES 4-8" circle in the top-right corner, in the color you choose. The cover prompt asks the AI to keep that corner clear.
- **Generate cover** or **Upload art** (if you made the cover in Canva, for example).
- The **back cover** is assembled automatically:
  - background color, 3 page thumbnails and the text;
  - the **barcode** area (bottom-right corner) is left clear.
- The **spine** is calculated from the page count. Spine text only with 80+ pages (KDP rule).

## 6. Listing tab

**Create with Claude** generates the title, subtitle, description (HTML accepted by KDP), 7 keywords, 3 categories, age range and a suggested price. Every field has a **copy** button for pasting into KDP. Details in [Listing and SEO](06-listing-and-seo.md).

## 7. Review tab

Before exporting, go through each item and click **Mark as reviewed**. There are 7 items:

1. title, subtitle and author;
2. drawings, one by one (click a drawing to approve or unapprove it);
3. interior PDF, viewed right there;
4. full cover as a PDF;
5. listing;
6. KDP settings;
7. copyright and AI.

- When you mark an item, the screen jumps to the next pending one. The bar on the left shows your progress.
- **The check mark clears itself** if the content changes afterwards (e.g. you redid a page or changed the title). The item then shows as "changed since review".
- If a PDF is out of date, use **Regenerate PDFs**.
- The Export tab shows the review progress in the pre-check and in the checklist.

## 8. Export tab

1. Read the **pre-check** and fix the red items.
2. **Interior PDF** and **Cover PDF**: the files are saved in `exports/` and open in a new tab.
3. Open the PDFs and check them page by page.
4. Follow the **checklist** and the [Publishing on KDP](05-publishing-on-kdp.md) guide.

> If you change pages after exporting the cover, **export the cover again**: the spine width depends on the page count.
