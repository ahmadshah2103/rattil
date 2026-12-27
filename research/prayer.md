# Prayer times: where they come from and how sure they are (25 December 2026)

Every authority works out its times in its own way. The app had one common formula for each city, so most places were wrong by minutes, and asr by up to 80 minutes where the later asr of the Ḥanafī school is usual. Now every country has its own table: [`methods.json`](../src/lib/prayer/methods.json), with the source next to the numbers. [`times.ts`](../src/lib/prayer/times.ts) works out the day from it, on the device.

| Next to 1,854 published times (336 days, 106 places, 64 countries) | Before | Now |
|---|---|---|
| the same minute | 20 % | 77 % |
| at most one minute away | 35 % | 97 % |
| at most two | 44 % | 99 % |
| at most five | 68 % | 99.5 % |

The published times are in [`tests/prayer-times.json`](../tests/prayer-times.json), with the page that each of them is from, and `npm test` compares them. Over the 18,082 days that were collected on the way, the result is the same.

## What the tables have that a common formula does not

- **The asr of the Ḥanafī school** in Pakistan, India, Bangladesh, Afghanistan, Central Asia and South Africa. It can be chosen anywhere.
- **Diyanet**, which many mosques in Europe follow: minutes for safety on sunrise, dhuhr, asr and maghrib, and the rule of the congress of 2021 in Istanbul for the bright nights of the north. It is only described in words. [`europe.ts`](../src/lib/prayer/europe.ts) gives the same minutes as their pages.
- **A rule of their own for summer** in Norway, Russia, Ireland, Belgium and London.
- **Isha as minutes after maghrib** on the Arabian Peninsula, and more of them during Ramadan in Saudi Arabia.
- **Iraq and Lebanon:** the app asks whose times it should show, the Sunni or the Shia ones.

## What is not certain

- **No official table was found** for: Afghanistan, Argentina, Barbados, Belarus, Benin, Brazil, Burkina Faso, Burundi, Cambodia, Cameroon, Chad, Chile, China, Colombia, Comoros, Congo - Kinshasa, Czechia, Côte d’Ivoire, Djibouti, Eritrea, Estonia, Ethiopia, Fiji, Gabon, Gambia, Georgia, Ghana, Greece, Guinea, Guinea-Bissau, Guyana, Hungary, Iceland, Israel, Jamaica, Latvia, Lebanon, Liberia, Liechtenstein, Lithuania, Luxembourg, Macao, Madagascar, Malawi, Mali, Malta, Mauritania, Mayotte, Mexico, Moldova, Mozambique, Myanmar, Nepal, Niger, Nigeria, North Macedonia, Panama, Philippines, Poland, Romania, Rwanda, Réunion, Sierra Leone, Slovakia, Somalia, South Korea, South Sudan, Spain, Suriname, Taiwan, Tanzania, Timor-Leste, Togo, Trinidad & Tobago, Turkmenistan, Uganda, Ukraine, Venezuela, Vietnam, Western Sahara, Zambia, Zimbabwe. The same is true for the United Kingdom outside London. There the app takes what is most likely, says so, and asks to compare with the mosque.
- **The method is stated, but little or nothing could be compared** for: Algeria, Australia, Canada, Cyprus, India, Iraq, New Zealand, Portugal, Syria, Yemen. For Saudi Arabia and Bahrain there was one day, in a reprint.
- **Only some seasons were compared** in Moscow and Paris, and one day in December in Jordan and Libya.
- **These fit less well:** Dushanbe (up to 20 minutes, its table goes in steps), Kosovo (7), Hong Kong and Constantine (4), Karachi (3).
- A mosque can differ from the table of its country. “Match your mosque” adds minutes to single prayers.

## To correct a country

Change its line in `methods.json`, add some published days to `tests/prayer-times.json`, and run `npm test`.

## Places and the Qibla

The cities are those of [GeoNames](https://www.geonames.org) with more than 5,000 people (`scripts/build-places.ts`). The compass is put right with the [World Magnetic Model 2025](https://www.ncei.noaa.gov/products/world-magnetic-model), to about a degree (`north.ts`).
