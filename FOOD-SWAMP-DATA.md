# Food swamp data

Both the ranked state chart and the standalone experimental county scatterplot use the **USDA Food Environment Atlas, 2025 release (2020 retailer counts)** exclusively. The county scatterplot is not embedded in the article.

## Retailer data

The shared loader, food-swamp-data.js, reads the USDA ArcGIS REST services:
- Stores25, FeatureServer layer 2: GEOID, groc20 (grocery stores), convs20 (convenience stores).
- Restaurants25_FastFood, FeatureServer layer 3: GEOID, ffr20 (fast-food restaurants).

The food swamp index is (fast-food restaurants + convenience stores) / grocery stores, following the traditional Retail Food Environment Index (Cooksey-Stowers et al., 2017). Both charts use the same release and year, without any Census retailer fallback. If the USDA service is unavailable, the chart shows an error and offers a retry. The data are fetched live from that release, not an immutable local snapshot.

## Ranked state comparison

Retailer counts are summed within each state across counties with complete, nonnegative counts, then the combined fast-food and convenience counts are divided by the total grocery count. Missing/suppressed counts are not imputed as zero. States with a zero grocery total have no defined ratio. Coverage varies and the tooltip reports the number of contributing counties. Ratios describe the included retail outlets, not neighborhood-level exposure or the share of residents living in a food swamp.

Poverty: Census SAIPE 2023. Food insecurity: USDA 2021–2023 average. Obesity: CDC BRFSS 2024. Poverty thirds are unweighted averages across available states/DC. Separate axes distinguish ratios from percentages.

## Standalone county scatterplot

Open food_swamp.html on a local HTTP server. Obesity and income are from data/counties.csv (CDC PLACES 2025 release, 2023 crude prevalence; ACS 2019–2023 median household income). Join on five-digit FIPS. Counties with missing counts or zero grocery stores are excluded. Pearson r and least-squares fit are unweighted across displayed counties and recomputed on state selection.

Sources:
- https://www.ers.usda.gov/data-products/food-environment-atlas/
- https://doi.org/10.3390/ijerph14111366

All comparisons are descriptive, not causal.
