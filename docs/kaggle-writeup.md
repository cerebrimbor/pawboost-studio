In PetFinder.my's past listings, more than one pet in four was still waiting after 100 days. Every one of those days costs food, medicine and care, and the pets who wait longest need the most help.

**PawBoost Studio finds those pets early and gets them funded first.** A 14 KB model predicts who is likely to wait. Donors see who needs them and why. Pet owners chip in by turning a photo of their own pet into a collectible card. And because the AI runs on each visitor's device, it costs PetFinder.my **nothing**, whether ten people visit or a hundred thousand.

It is live, and you can try it now:

- **Site:** https://pawboost-studio.vercel.app
- **Code (MIT):** https://github.com/cerebrimbor/pawboost-studio
- **Notebook:** https://www.kaggle.com/code/cerebrimbor/pawboost-studio-ai-fur-good

## Two reasons to give

**"This pet needs me."** The Priority page puts the pet who needs help most at the top and says why in one plain sentence. Donors see what their money buys, item by item, from vaccinations to surgery. They pick an amount, pay by FPX, Touch 'n Go or card, and see the fee before they confirm. Money already raised never changes a pet's place, so a popular pet can't push a forgotten one down.

**"I want that card."** Plenty of pet owners never open a donation page, but they love showing off their own cat. In the Photo Studio they upload a photo, get instant tips to improve it, and watch it become a PawCard in one of three finishes. The preview is free. A gift of RM 5 or more unlocks the full-size card, and the money goes to a rescue pet they choose. That brings in people ordinary donation pages miss, and each card they share can bring more.

PawBoost Studio keeps 0%. At launch, payments go through a Malaysian gateway straight to PetFinder.my or a verified shelter account.

**In this demo,** checkout and payouts are simulated, the pets and shelters are examples, and new listings last until you reload. The model scoring, photo checks, card maker and abuse checks are all real and run live on whatever you enter.

## A model that earns its place

It learned from 14,993 PetFinder.my listings to predict one thing: will this pet still be waiting after 100 days (`AdoptionSpeed == 4`)? All scores come from 5-fold cross-validation.

| Model | ROC-AUC | Brier |
|---|---|---|
| Same guess for every pet | 0.500 | 0.202 |
| Logistic regression | 0.699 | 0.182 |
| **Small neural network (used)** | **0.725** | **0.176** |
| Random forest | 0.733 | 0.175 |
| Gradient boosting | 0.735 | 0.174 |
| LightGBM | 0.737 | 0.173 |

**Small on purpose.** The network gets within 0.012 of LightGBM, then exports to a 13.8 KB ONNX file that runs in 163 lines of plain TypeScript. There is no server, no WebAssembly download and no API key. It is also stable, averaging 0.726 over three random seeds.

**Fair on purpose.** Photo count and story length would raise the score to 0.742. They would also let a rescuer climb the queue by deleting photos. I left them out, along with medical keywords, so the queue can't be gamed that way.

**From risk to rescue.** The predicted risk gives up to 60 of the 100 priority points. Clear, fixed rules add up to 40 more for injury, age and being outside the Klang Valley, where pets wait longer. Anyone can read the rules, and a shelter can change them.

**Tested group by group.** Predictions stay close to what really happened for dogs, cats and both regions:

| Group | Pets | Expected to wait | Really waited |
|---|---|---|---|
| Dogs | 8,132 | 31% | 30% |
| Cats | 6,861 | 27% | 26% |
| Klang Valley | 12,559 | 28% | 27% |
| Outside Klang Valley | 2,434 | 36% | 35% |
| No photo | 341 | 32% | 62% |

The last row is the one big miss, and it shaped the product. Pets without a photo wait far longer than their other details suggest, so **every new listing must have a photo before it can go live.** At the high end the raw model ran a little hot (it said 67%, 59% waited), so the site shows a corrected figure.

**Only models that work get used.** I also trained one on 9,912 Pawpularity photos. It could not beat guessing the average (RMSE 20.593 against 20.592), so it does not score anyone's pet. The photo tips use direct measurements of sharpness, lighting, contrast, colour and framing instead.

## Built so donors can trust it

Every new listing has to pass five checks before it is published:

1. The goal must fit the estimated care cost, up to 2.2 times at most.
2. Links, phone numbers and outside payment details are blocked, so money can't be steered off the site.
3. Photos already used by another campaign are caught by image fingerprint, even if they were resized.
4. A hidden field catches simple bots.
5. One visit can add five campaigns at most.

At launch, the same checks move to PetFinder.my's server, with a person approving each listing.

## Nearly every ringgit goes to the animals

| Per 1,000 users | Per month |
|---|---|
| AI inference | USD 0.00 |
| Hosting | USD 0.00 |

The whole site builds to about 2 MB of static files with no server code. A thousand first visits use about 1 GB, so a free static host covers it with plenty of room.

With nothing to pay for AI or hosting, the payment fee is the only cost left. These are projections, using Billplz's published 2026 rates with tax (RM 1.25 flat for FPX, 1.5% for e-wallets):

| Per 1,000 users | Raised | Shelters get by e-wallet | By FPX |
|---|---|---|---|
| 1% give: 7 PawCards at RM 10, 3 sponsors at RM 25 | RM 145 | RM 142.65 (98%) | RM 131.50 (91%) |
| 6% give: 40 PawCards, 20 sponsors | RM 900 | RM 885 (98%) | RM 819 (91%) |

The first row uses the [1.0% of visitors who gave](https://2019.mrbenchmarks.com/numbers) across nonprofit sites in M+R's 2019 study. The second is the goal the PawCard is built to reach, by giving pet owners something they want in return. The demo's checkout shows simpler example fees.

## Ready to grow

PetFinder.my could host this tomorrow for free. The next steps are connecting a payment gateway, agreeing care prices with a partner clinic, and retraining on recent listings. The training script, the notebook and the browser checks are all in the repo, under an MIT licence.

Somewhere tonight, a dog will hear footsteps and look up. PawBoost Studio helps make sure someone is coming.
