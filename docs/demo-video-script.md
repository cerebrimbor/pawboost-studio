# PawBoost — 2:30 YouTube Demo Video Script (Top-100 Screening)

**Target Length:** 2 minutes 30 seconds (strictly under the 3:00 Kaggle limit)  
**Resolution:** 1920×1080 (16:9 desktop capture, clean browser window at 100% zoom, no bookmarks bar)  
**Goal:** Immediately prove to screening judges that PawBoost is (1) a working, polished digital fundraising system, (2) backed by real, honest, anti-gaming browser ML on fresh inputs, and (3) runs at **$0.00 inference cost per 1,000 active users**.

---

### [0:00 – 0:25] Hook & The Fundraising Problem
**Screen:** Open live production URL (`Priority` tab — Blush hero + Pak Cik Bobo first in line).  
**Narration:**
> "In PetFinder.my's historical data, 28% of rescue pets are still waiting for a home after 100 days—mostly older dogs, mixed breeds, injured rescues, and pets outside the Klang Valley. Yet small shelters can't afford cloud AI bills to run smart fundraising tools. This is **PawBoost**: a purely digital fundraising system powered by real machine learning running **100% in the visitor's browser** at **$0.00 inference cost per 1,000 active users**."

---

### [0:25 – 0:55] Engine 1 — Priority Queue & Transparent Micro-Donations
**Screen:**
1. Scroll slowly past Pak Cik Bobo's hero card down to **Next in line**, click `Dogs` / `Cats` filters, click **Read the story** on Pak Cik Bobo to open the `PetDetails` dialog showing the itemized **What the money pays for** receipt and plain-English wait odds.
2. Click **Sponsor Pak Cik Bobo**, select `RM 25`, toggle between `FPX (1.5%)` and `Touch 'n Go eWallet (1.8%)` so the live fee split updates, and click **Give RM 25** to show the Thank You receipt & updated progress bar.

**Narration:**
> "Our Urgency Model ranks pets by predicted 100-day wait risk and medical need—not by who has the best photos or most money already raised. Donors see a plain-English reason, an itemized veterinary budget, and exact payment fees before giving—from 1.5% on FPX to 2.9% on Card. Everything here is a clearly labeled sandbox checkout, leaving 97.1% to 98.5% net for the shelter."

---

### [0:55 – 1:30] Engine 2 — PawCard Photo Studio (Premium Feature Award)
**Screen:**
1. Click **Photo Studio** tab.
2. Click **Sample: Blurry photo** first so the judge sees Sharpness drop and the instant Canvas photo tips (`Make it sharper`, `Fix the light`).
3. Upload a **fresh pet photo** from your computer, type a custom pet name (e.g. `Biscuit`), switch finish between `Emerald`, `Sunset`, and `Midnight`.
4. Click **Give and get this card**, complete simulated `RM 10` donation → show watermark disappearing, heart burst animation, and click **Download HD PawCard** (1080×1440 PNG).

**Narration:**
> "To bring in everyday pet owners who wouldn't normally visit a shelter page, our **Photo Studio** runs five device-local Canvas picture checks—never uploading the photo to a server—and builds a collectible PawCard. Notably, we tested PetFinder's Pawpularity metadata model and found it performs no better than guessing the average, so we honestly removed any fake popularity score from the card. An optional RM 5+ donation removes the watermark and sends the net proceeds to the rescue pet they choose."

---

### [1:30 – 2:05] Fresh-Input Rescuer Builder & Anti-Abuse Guard
**Screen:**
1. Click **Rescuers** tab.
2. Click **Fill in an example** (or type a fresh pet live), drag the **Age** slider and switch **Health** to `Serious injury` so the circular **Urgency score**, **100-day wait risk**, **Top drivers**, and **Budget estimate** update live in real time.
3. Demonstrate the **Anti-Abuse Guard**: type `5000` in the goal field (immediately flags *Sensible goal*) and paste `whatsapp me` in the story (immediately flags *Story has no links or payment details*).
4. Fix both (`Use this amount`, clean story), upload a fresh photo, click **Publish to priority queue**, and click **See Comot on the Priority page** to show the new pet ranked live!

**Narration:**
> "Rescuers can publish new campaigns on fresh inputs with real-time browser ONNX scoring. To prevent gaming, our 19-feature urgency model deliberately excludes photo count and story wording—uploading fewer photos will never push a pet up the queue. And five built-in anti-abuse checks catch inflated goals, off-platform payment links, duplicate photos via 64-bit perceptual hashing, bots, and spam bursts."

---

### [2:05 – 2:30] Validation, $0.00 Economics & Close
**Screen:**
1. Click **Validation** tab.
2. Show the 4 KPI cards (`$0.00`, `14.0 KB`, `0.725` ROC-AUC, `91 to 98%` net to shelters), drag the **Visitors a month** slider from `5,000` to `50,000` (AI inference stays `$0.00`), and scroll briefly past the 5-fold CV table, Calibration audit, Subgroup error analysis, and honest Pawpularity table.

**Narration:**
> "Every metric comes directly from 5-fold cross-validation in our public Kaggle Notebook. Our 14 KB ONNX models run via a 163-line JavaScript runner—cutting first-visit size to under 1 MB with zero API keys and zero inference cost even at 50,000 monthly visitors. PawBoost is 100% open source under MIT. Thanks for watching!"
