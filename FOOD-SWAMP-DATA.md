# Experimental county food-swamp scatterplot

Open food_swamp.html on a local HTTP server, The standalone county scatterplot is retained for testing but no longer embedded in the article. The ranked state chart contains the food swamp option.

Preferred matched 2023 comparison: run `python3 scripts/build_food_swamp.py` from repository root. The script downloads the official 2023 Census CBP county ZIP and writes data/food-swamp-2023.csv. If download fails, download the ZIP manually and pass its path to the script. Alternatively unzip and choose the original TXT/CSV in the chart. Browser imports are not persisted.

NAICS 2017 codes: 722513 limited-service restaurants, 445120 convenience stores, 447110 gas stations with convenience stores, 445110 grocery stores. Index = (722513 + 445120 + 447110) / 445110. Missing counts are not interpreted as zero; counties without all four observed counts or with zero grocery stores are excluded.

If no local snapshot exists, the page attempts USDA Food Environment Atlas 2025 release REST services (2020 counts): Stores25 layer 2 (groc20, convs20), Restaurants25 layer 3 (ffr20). The page identifies different measurement years explicitly. No simulated data.

Obesity and income are existing data/counties.csv (CDC PLACES 2025 release, 2023 crude prevalence; ACS 2019–2023 median household income). Join by five-digit FIPS; changed boundaries are not guessed. Income colors use fixed <$60k, $60–<$90k, ≥$90k bins. Pearson r and least-squares fit are unweighted across displayed counties and recomputed on state selection. This is exploratory, not causal. See COUNTY-DATA.md.

Sources: https://www.census.gov/data/datasets/2023/econ/cbp/2023-cbp.html ; https://www.ers.usda.gov/data-products/food-environment-atlas/ ; https://doi.org/10.3390/ijerph14111366

## Ranked state chart toggle
The food insecurity chart has a Food swamp index option. It sums available complete county retailer counts by state before calculating the ratio, so this is a coverage-limited estimate, not an official statewide total. The chart reports how many counties contribute and their overlap with the existing county reference. Obesity and poverty retain the original 2024/2023 measures. Separate ratio and percentage axes avoid comparing unlike units. The USDA fast-food service is Restaurants25_FastFood layer 3.
