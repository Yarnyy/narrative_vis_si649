# Shared data

Both visualizations load `data/brfss.csv` using `brfss.js`. The CSV is a compact extract of the supplied BRFSS export, containing the 21,888 unique records used by the existing visualizations, including blank estimates for nonreporting states. It preserves survey year, state, question and stratification IDs, prevalence, confidence limits and sample size. It is not the complete 49 MB export. All retained values were checked against the original. No survey observations remain embedded in the HTML. Map geometry and presentation metadata remain embedded.

Run locally with `python3 -m http.server 8000` and visit http://localhost:8000/ (or use GitHub Pages). Do not open via file:// because CSV fetching requires HTTP.
